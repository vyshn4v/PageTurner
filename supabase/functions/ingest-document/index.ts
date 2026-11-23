// Supabase Edge Function: ingest-document
// Offloaded serverless text extraction, chunking, and embedding generation
// Runtime: Deno

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import { GoogleGenerativeAI, TaskType } from "https://esm.sh/@google/generative-ai@0.21.0";
import { getDocumentProxy, extractText } from "npm:unpdf@0.12.1";
import mammoth from "npm:mammoth@1.8.0";
import { Buffer } from "node:buffer";

// ==========================================
// Configurable Ingestion Constants
// ==========================================
const MODEL_NAME = Deno.env.get("GEMINI_EMBEDDING_MODEL") ?? "gemini-embedding-001";
const OUTPUT_DIMENSIONALITY = 768;
const BATCH_SIZE = 10;
const BATCH_PAUSE_MS = 4500; // 4.5s delay keeps token usage strictly < 30k tokens/min on Free Tier
const MAX_CHUNKS = 180; // Guard against Edge Function wall-clock timeout
const INSERT_GROUP_SIZE = 100; // PostgREST vector insertion batch size
const CHUNK_SIZE = 800;
const CHUNK_OVERLAP = 150;
const PROCESSING_LEASE_MS = 60000; // 60s concurrency lease to avoid duplicate webhook replays

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";

// Parse SUPABASE_SECRET_KEYS (JSON dictionary of secret keys in Supabase default env)
const getServiceRoleKey = (): string => {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null) {
        return (
          parsed.default ||
          parsed.service_role ||
          parsed.service_role_key ||
          Object.values(parsed)[0] ||
          ""
        );
      }
    } catch {
      return raw;
    }
  }
  return (
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
    Deno.env.get("SUPABASE_SECRET_KEY") ??
    ""
  );
};

const SUPABASE_SERVICE_ROLE_KEY = getServiceRoleKey();
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";

serve(async (req) => {
  const startTime = Date.now();
  console.log(`\n======================================================`);
  console.log(`[ingest-document] >>> INCOMING REQUEST: ${req.method} ${req.url}`);
  console.log(`[ingest-document] Headers: Content-Type=${req.headers.get("content-type")}, Auth=${Boolean(req.headers.get("authorization"))}`);

  // Support CORS preflight
  if (req.method === "OPTIONS") {
    console.log(`[ingest-document] Responding 200 to CORS preflight`);
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  let docId: string | null = null;
  let path: string | null = null;
  let mime: string | null = null;

  try {
    const rawBody = await req.json();
    console.log(`[ingest-document] Payload parsed:`, JSON.stringify(rawBody, null, 2));

    const isRetry = Boolean(
      rawBody.isRetry ||
      rawBody.type === "RETRY" ||
      rawBody.retry === true ||
      req.headers.get("x-is-retry") === "true"
    );

    let existingDoc: { id: string; mime_type: string; filename: string; status: string; updated_at: string } | null = null;

    // 1. Identify Payload Source (Supabase Storage Webhook vs Direct Call)
    if (rawBody.record && (rawBody.table === "objects" || rawBody.schema === "storage" || rawBody.record.bucket_id || rawBody.record.name)) {
      console.log(`[ingest-document] Detected source: Supabase Storage Webhook / Storage Payload`);
      const record = rawBody.record;

      console.log(`[ingest-document] Storage bucket: "${record.bucket_id}", Object name: "${record.name}"`);

      // Only process uploads to the 'documents' bucket
      if (record.bucket_id && record.bucket_id !== "documents") {
        console.log(`[ingest-document] Skipping non-document bucket: "${record.bucket_id}"`);
        return new Response(
          JSON.stringify({ message: `Ignored upload in bucket: ${record.bucket_id}` }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      path = record.name || rawBody.filePath;
      mime = record.metadata?.mimetype || rawBody.mimeType || "application/octet-stream";

      console.log(`[ingest-document] Querying public.documents for file_path: "${path}"...`);

      // Look up matching document record in public.documents
      let docQuery = supabase
        .from("documents")
        .select("id, mime_type, filename, status, updated_at");

      if (rawBody.documentId) {
        docQuery = docQuery.eq("id", rawBody.documentId);
      } else if (path) {
        docQuery = docQuery.eq("file_path", path);
      }

      let { data: doc, error: docLookupError } = await docQuery.maybeSingle();

      if (docLookupError) {
        console.warn(`[ingest-document] Initial DB lookup error: ${docLookupError.message}`);
      }

      // Brief retry if DB record insertion finishes milliseconds after storage hook
      if (!doc && path) {
        console.log(`[ingest-document] Record not found yet, retrying in 1000ms...`);
        await new Promise((r) => setTimeout(r, 1000));
        const retry = await supabase
          .from("documents")
          .select("id, mime_type, filename, status, updated_at")
          .eq("file_path", path)
          .maybeSingle();
        doc = retry.data;
      }

      if (doc) {
        existingDoc = doc;
        docId = doc.id;
        if (doc.mime_type) mime = doc.mime_type;
        console.log(`[ingest-document] Match confirmed in DB -> Document ID: ${docId} ("${doc.filename}")`);
      } else {
        console.warn(`[ingest-document] Warning: No document row found in DB matching file_path "${path}"`);
      }
    } else {
      console.log(`[ingest-document] Detected source: Direct API invocation`);
      docId = rawBody.documentId;
      path = rawBody.filePath;
      mime = rawBody.mimeType;
      console.log(`[ingest-document] Target: docId=${docId}, path=${path}, mime=${mime}`);

      if (docId) {
        const { data: doc } = await supabase
          .from("documents")
          .select("id, mime_type, filename, status, updated_at")
          .eq("id", docId)
          .maybeSingle();
        existingDoc = doc;
      }
    }

    if (!docId || !path) {
      console.error(`[ingest-document] Rejecting (HTTP 400): Missing docId ("${docId}") or path ("${path}")`);
      return new Response(
        JSON.stringify({
          error: "Missing documentId or filePath in payload",
          details: { docId, path },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // 2. Check for duplicate run / webhook replay (within 60 seconds lease)
    // NOTE: Explicit retry requests bypass the lease check
    if (!isRetry && existingDoc && existingDoc.status === "PROCESSING" && existingDoc.updated_at) {
      const updatedAtMs = new Date(existingDoc.updated_at).getTime();
      const ageMs = Date.now() - updatedAtMs;
      if (ageMs < PROCESSING_LEASE_MS) {
        console.log(`[ingest-document] Document ${docId} is already processing (lease active, started ${Math.round(ageMs / 1000)}s ago). Exiting.`);
        return new Response(
          JSON.stringify({ message: "Already processing", documentId: docId }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
    } else if (isRetry) {
      console.log(`[ingest-document] Document ${docId} is being retried. Bypassing lease check.`);
    }

    // 3. Mark document as PROCESSING in DB
    console.log(`[ingest-document] Marking document ${docId} as PROCESSING...`);
    const { error: statusUpdateError } = await supabase
      .from("documents")
      .update({ status: "PROCESSING", error_message: null, updated_at: new Date().toISOString() })
      .eq("id", docId);

    if (statusUpdateError) {
      console.warn(`[ingest-document] Notice: Could not set status to PROCESSING: ${statusUpdateError.message}`);
    }

    // 4. Download raw file buffer from Supabase Storage
    console.log(`[ingest-document] Downloading file from storage bucket "documents" at path "${path}"...`);
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("documents")
      .download(path);

    if (downloadError || !fileData) {
      throw new Error(`Failed to download file from storage: ${downloadError?.message || "File missing"}`);
    }
    console.log(`[ingest-document] File downloaded successfully. Size: ${fileData.size} bytes`);

    let extractedText = "";

    // 5. Real text extraction based on file format
    console.log(`[ingest-document] Extracting text content (MIME: ${mime}, Path: ${path})...`);
    const lowerPath = path.toLowerCase();

    // Explicitly reject old binary .doc format
    if (mime?.includes("msword") || lowerPath.endsWith(".doc")) {
      throw new Error("Old .doc files are not supported. Please upload .docx or PDF.");
    }

    if (mime?.includes("pdf") || lowerPath.endsWith(".pdf")) {
      console.log(`[ingest-document] Parsing PDF via unpdf...`);
      const buffer = await fileData.arrayBuffer();
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: true });
      extractedText = Array.isArray(text) ? text.join("\n") : (text || "");
    } else if (
      mime?.includes("vnd.openxmlformats-officedocument.wordprocessingml.document") ||
      lowerPath.endsWith(".docx")
    ) {
      console.log(`[ingest-document] Parsing DOCX via mammoth...`);
      const buffer = await fileData.arrayBuffer();
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buffer) });
      extractedText = value || "";
    } else if (mime?.includes("text") || lowerPath.endsWith(".txt")) {
      console.log(`[ingest-document] Decoding plain text...`);
      try {
        extractedText = await fileData.text();
      } catch {
        const buffer = await fileData.arrayBuffer();
        const decoder = new TextDecoder("utf-8", { fatal: false });
        extractedText = decoder.decode(buffer);
      }
    } else {
      // General text fallback
      try {
        extractedText = await fileData.text();
      } catch {
        const buffer = await fileData.arrayBuffer();
        const decoder = new TextDecoder("utf-8", { fatal: false });
        extractedText = decoder.decode(buffer);
      }
    }

    const isPdfFile = Boolean(mime?.includes("pdf") || lowerPath.endsWith(".pdf"));

    // Strip BOM, null bytes, and trim whitespace
    extractedText = extractedText.replace(/^\uFEFF/, "").replace(/\0/g, "").trim();
    console.log(`[ingest-document] Text extraction finished. Total characters: ${extractedText.length}`);

    // Validate extracted text
    if (isPdfFile && extractedText.length < 10) {
      throw new Error("No readable text found in PDF (scanned or image-only PDF? Please upload a PDF with selectable text).");
    }

    if (extractedText.length === 0) {
      throw new Error("No readable text found in the document. The file appears to be empty.");
    }

    // 6. Recursive character chunking (800 chars with 150 overlap)
    const chunks: string[] = [];

    for (let i = 0; i < extractedText.length; i += CHUNK_SIZE - CHUNK_OVERLAP) {
      const chunk = extractedText.substring(i, i + CHUNK_SIZE).trim();
      if (chunk.length > 0) {
        chunks.push(chunk);
      }
    }

    if (chunks.length === 0) {
      chunks.push(extractedText);
    }
    console.log(`[ingest-document] Created ${chunks.length} text chunk(s) for vector embedding.`);

    // Fail early if document exceeds wall-clock execution capacity
    if (chunks.length > MAX_CHUNKS) {
      throw new Error(`Document exceeds the demo size limit (approx. 20–25 pages). Please upload a smaller or shorter document.`);
    }

    // 7. Generate 768-dimensional embeddings using batchEmbedContents with retry backoff & 4.5s pacing
    console.log(`[ingest-document] Initializing Google Gemini model: ${MODEL_NAME} (Key present: ${Boolean(GEMINI_API_KEY)})...`);
    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    const embeddingModel = genAI.getGenerativeModel({ model: MODEL_NAME });
    const recordsToInsert = [];

    const numBatches = Math.ceil(chunks.length / BATCH_SIZE);
    console.log(`[ingest-document] Processing ${chunks.length} chunks across ${numBatches} batch(es) (Batch size: ${BATCH_SIZE}, Pause: ${BATCH_PAUSE_MS}ms)...`);

    for (let batchIdx = 0; batchIdx < numBatches; batchIdx++) {
      const start = batchIdx * BATCH_SIZE;
      const end = Math.min(start + BATCH_SIZE, chunks.length);
      const batchChunks = chunks.slice(start, end);

      const requests = batchChunks.map((chunkText) => ({
        content: { role: "user", parts: [{ text: chunkText }] },
        taskType: TaskType.RETRIEVAL_DOCUMENT,
        outputDimensionality: OUTPUT_DIMENSIONALITY,
      }));

      // Embed batch with retry logic for 429 quota rate limits
      let batchEmbeddings: { values: number[] }[] = [];
      const MAX_RETRIES = 4;

      for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
          console.log(`[ingest-document] Embedding batch ${batchIdx + 1}/${numBatches} (chunks ${start + 1}–${end})...`);
          const res = await embeddingModel.batchEmbedContents({ requests });
          batchEmbeddings = res.embeddings;
          break;
        } catch (err: any) {
          const errMsg = err?.message || String(err);
          const is429 =
            errMsg.includes("429") ||
            errMsg.includes("Quota exceeded") ||
            errMsg.includes("RESOURCE_EXHAUSTED");

          if (is429 && attempt < MAX_RETRIES) {
            let waitMs = 15000;
            const match =
              errMsg.match(/retry in ([0-9.]+)s/i) ||
              errMsg.match(/"retryDelay":\s*"([0-9.]+)s"/i);
            if (match && match[1]) {
              waitMs = Math.ceil(parseFloat(match[1]) * 1000) + 1500;
            } else {
              waitMs = (attempt + 1) * 15000;
            }

            console.warn(
              `[ingest-document] 429 Rate limit hit on batch ${batchIdx + 1}. Sleeping ${Math.round(waitMs / 1000)}s before retry (attempt ${attempt + 1}/${MAX_RETRIES})...`
            );
            await new Promise((resolve) => setTimeout(resolve, waitMs));
            continue;
          }

          throw new Error(`Failed to embed batch ${batchIdx + 1}: ${errMsg}`);
        }
      }

      for (let i = 0; i < batchChunks.length; i++) {
        const globalIdx = start + i;
        recordsToInsert.push({
          document_id: docId,
          chunk_index: globalIdx,
          content: batchChunks[i],
          embedding: batchEmbeddings[i].values,
        });
      }

      // Pacing pause between batches (4.5s) to guarantee token usage stays under 30k tokens/min on Free Tier
      if (batchIdx < numBatches - 1) {
        console.log(`[ingest-document] Pausing ${BATCH_PAUSE_MS}ms before batch ${batchIdx + 2} to respect token limits...`);
        await new Promise((resolve) => setTimeout(resolve, BATCH_PAUSE_MS));
      }
    }
    console.log(`[ingest-document] All ${recordsToInsert.length} embeddings computed successfully via batchEmbedContents.`);

    // 8. Clean existing chunks for idempotency on retries
    console.log(`[ingest-document] Clearing existing chunks for document ${docId}...`);
    await supabase.from("document_chunks").delete().eq("document_id", docId);

    // 9. Insert vector chunks into PostgreSQL document_chunks table in groups of 100
    const numInsertGroups = Math.ceil(recordsToInsert.length / INSERT_GROUP_SIZE);
    console.log(`[ingest-document] Saving ${recordsToInsert.length} vector records to "document_chunks" across ${numInsertGroups} group(s)...`);

    for (let g = 0; g < numInsertGroups; g++) {
      const gStart = g * INSERT_GROUP_SIZE;
      const gEnd = Math.min(gStart + INSERT_GROUP_SIZE, recordsToInsert.length);
      const groupRecords = recordsToInsert.slice(gStart, gEnd);

      const { error: insertError } = await supabase
        .from("document_chunks")
        .insert(groupRecords);

      if (insertError) {
        throw new Error(`Failed to save document chunks (group ${g + 1}/${numInsertGroups}): ${insertError.message}`);
      }
    }
    console.log(`[ingest-document] All vector chunks saved successfully in database.`);

    // 10. Mark document as COMPLETED
    console.log(`[ingest-document] Updating document ${docId} status to COMPLETED...`);
    const { error: completeError } = await supabase
      .from("documents")
      .update({
        status: "COMPLETED",
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", docId);

    if (completeError) {
      console.warn(`[ingest-document] Warning setting COMPLETED status: ${completeError.message}`);
    }

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`[ingest-document] === SUCCESS: Document ${docId} fully processed in ${duration}s ===\n`);

    return new Response(
      JSON.stringify({ success: true, documentId: docId, chunksCount: chunks.length }),
      {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(`[ingest-document] !!! PROCESSING ERROR: ${errorMsg}`);
    if (error instanceof Error && error.stack) {
      console.error(`[ingest-document] Stack trace:\n${error.stack}`);
    }

    // If we have docId, record the failure status in DB
    if (docId) {
      try {
        console.log(`[ingest-document] Recording FAILED status in DB for doc ${docId}...`);
        await supabase
          .from("documents")
          .update({
            status: "FAILED",
            error_message: errorMsg,
            updated_at: new Date().toISOString(),
          })
          .eq("id", docId);
      } catch (dbErr) {
        console.error("[ingest-document] Failed to record failure in DB:", dbErr);
      }
    }

    return new Response(
      JSON.stringify({ success: false, error: errorMsg }),
      {
        headers: { "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});
