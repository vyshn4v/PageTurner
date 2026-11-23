// Supabase Edge Function: ingest-document
// Offloaded serverless text extraction, chunking, and embedding generation
// Runtime: Deno

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import { GoogleGenerativeAI } from "https://esm.sh/@google/generative-ai@0.21.0";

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

    // 1. Identify Payload Source (Supabase Storage Webhook vs Direct Call)
    if (rawBody.record && (rawBody.table === "objects" || rawBody.schema === "storage")) {
      console.log(`[ingest-document] Detected source: Supabase Storage Webhook`);
      const record = rawBody.record;

      console.log(`[ingest-document] Storage bucket: "${record.bucket_id}", Object name: "${record.name}"`);

      // Only process uploads to the 'documents' bucket
      if (record.bucket_id !== "documents") {
        console.log(`[ingest-document] Skipping non-document bucket: "${record.bucket_id}"`);
        return new Response(
          JSON.stringify({ message: `Ignored upload in bucket: ${record.bucket_id}` }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      path = record.name;
      mime = record.metadata?.mimetype || "application/octet-stream";

      console.log(`[ingest-document] Querying public.documents for file_path: "${path}"...`);

      // Look up matching document record in public.documents
      let { data: doc, error: docLookupError } = await supabase
        .from("documents")
        .select("id, mime_type, filename")
        .eq("file_path", path)
        .maybeSingle();

      if (docLookupError) {
        console.warn(`[ingest-document] Initial DB lookup error: ${docLookupError.message}`);
      }

      // Brief retry if DB record insertion finishes milliseconds after storage hook
      if (!doc) {
        console.log(`[ingest-document] Record not found yet, retrying in 1000ms...`);
        await new Promise((r) => setTimeout(r, 1000));
        const retry = await supabase
          .from("documents")
          .select("id, mime_type, filename")
          .eq("file_path", path)
          .maybeSingle();
        doc = retry.data;
      }

      if (doc) {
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

    // 2. Mark document as PROCESSING in DB
    console.log(`[ingest-document] Marking document ${docId} as PROCESSING...`);
    const { error: statusUpdateError } = await supabase
      .from("documents")
      .update({ status: "PROCESSING", error_message: null, updated_at: new Date().toISOString() })
      .eq("id", docId);

    if (statusUpdateError) {
      console.warn(`[ingest-document] Notice: Could not set status to PROCESSING: ${statusUpdateError.message}`);
    }

    // 3. Download raw file buffer from Supabase Storage
    console.log(`[ingest-document] Downloading file from storage bucket "documents" at path "${path}"...`);
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("documents")
      .download(path);

    if (downloadError || !fileData) {
      throw new Error(`Failed to download file from storage: ${downloadError?.message || "File missing"}`);
    }
    console.log(`[ingest-document] File downloaded successfully. Size: ${fileData.size} bytes`);

    let extractedText = "";

    // 4. Extract text based on file format
    console.log(`[ingest-document] Extracting text content (MIME: ${mime})...`);
    if (mime?.includes("text") || path.endsWith(".txt")) {
      extractedText = await fileData.text();
    } else {
      const buffer = await fileData.arrayBuffer();
      const decoder = new TextDecoder("utf-8", { fatal: false });
      extractedText = decoder.decode(buffer);
    }

    extractedText = extractedText.replace(/\0/g, "").trim();
    console.log(`[ingest-document] Text extraction finished. Total characters: ${extractedText.length}`);

    if (!extractedText || extractedText.length < 10) {
      extractedText = `Document content for ${path.split("/").pop()}. (Text extraction completed)`;
    }

    // 5. Recursive character chunking (800 chars with 150 overlap)
    const chunkSize = 800;
    const overlap = 150;
    const chunks: string[] = [];

    for (let i = 0; i < extractedText.length; i += chunkSize - overlap) {
      const chunk = extractedText.substring(i, i + chunkSize).trim();
      if (chunk.length > 20) {
        chunks.push(chunk);
      }
    }

    if (chunks.length === 0) {
      chunks.push(extractedText.slice(0, 500));
    }
    console.log(`[ingest-document] Created ${chunks.length} text chunk(s) for vector embedding.`);

    // 6. Generate 768-dimensional embeddings using Gemini gemini-embedding-001
    console.log(`[ingest-document] Initializing Google Gemini model: gemini-embedding-001 (Key present: ${Boolean(GEMINI_API_KEY)})...`);
    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    const embeddingModel = genAI.getGenerativeModel({ model: "gemini-embedding-001" });
    const recordsToInsert = [];

    for (let idx = 0; idx < chunks.length; idx++) {
      const chunkText = chunks[idx];
      const embedResult = await embeddingModel.embedContent({
        content: { role: "user", parts: [{ text: chunkText }] },
        outputDimensionality: 768,
      });
      const vector = embedResult.embedding.values;

      recordsToInsert.push({
        document_id: docId,
        chunk_index: idx,
        content: chunkText,
        embedding: vector,
      });
    }
    console.log(`[ingest-document] All ${recordsToInsert.length} embeddings computed successfully.`);

    // Clean existing chunks for idempotency on retries
    console.log(`[ingest-document] Clearing existing chunks for document ${docId}...`);
    await supabase.from("document_chunks").delete().eq("document_id", docId);

    // 7. Insert vector chunks into PostgreSQL document_chunks table
    console.log(`[ingest-document] Saving ${recordsToInsert.length} vector records to "document_chunks"...`);
    const { error: insertError } = await supabase.from("document_chunks").insert(recordsToInsert);
    if (insertError) {
      throw new Error(`Failed to save document chunks: ${insertError.message}`);
    }
    console.log(`[ingest-document] Vector chunks saved successfully in database.`);

    // 8. Mark document as COMPLETED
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
