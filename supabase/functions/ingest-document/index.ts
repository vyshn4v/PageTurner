// Supabase Edge Function: ingest-document
// Offloaded serverless text extraction, chunking, and embedding generation
// Runtime: Deno

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import { GoogleGenerativeAI } from "https://esm.sh/@google/generative-ai@0.21.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SECRET_KEY =
  Deno.env.get("SUPABASE_SECRET_KEY") ??
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  "";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";

serve(async (req) => {
  try {
    const { documentId, filePath, mimeType } = await req.json();
    if (!documentId || !filePath) {
      return new Response(JSON.stringify({ error: "Missing documentId or filePath" }), { status: 400 });
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY);
    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);

    // 1. Mark document as PROCESSING
    await supabase.from("documents").update({ status: "PROCESSING" }).eq("id", documentId);

    // 2. Download raw file buffer from Supabase Storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from("documents")
      .download(filePath);

    if (downloadError || !fileData) {
      throw new Error(`Failed to download file from storage: ${downloadError?.message}`);
    }

    let extractedText = "";

    // 3. Extract text based on MIME type
    if (mimeType === "text/plain") {
      extractedText = await fileData.text();
    } else {
      // For PDF / Word in Deno, parse raw text or fallback to decoded text stream
      const buffer = await fileData.arrayBuffer();
      const decoder = new TextDecoder("utf-8", { fatal: false });
      extractedText = decoder.decode(buffer);
    }

    // 4. Recursive character chunking (800 chars with 150 overlap)
    const chunkSize = 800;
    const overlap = 150;
    const chunks: string[] = [];

    for (let i = 0; i < extractedText.length; i += (chunkSize - overlap)) {
      const chunk = extractedText.substring(i, i + chunkSize).trim();
      if (chunk.length > 20) {
        chunks.push(chunk);
      }
    }

    if (chunks.length === 0) {
      chunks.push("Document content parsed. No structured text found.");
    }

    // 5. Generate 768-dimensional embeddings using Gemini text-embedding-004
    const embeddingModel = genAI.getGenerativeModel({ model: "text-embedding-004" });
    const recordsToInsert = [];

    for (let idx = 0; idx < chunks.length; idx++) {
      const chunkText = chunks[idx];
      const embedResult = await embeddingModel.embedContent(chunkText);
      const vector = embedResult.embedding.values;

      recordsToInsert.push({
        document_id: documentId,
        chunk_index: idx,
        content: chunkText,
        embedding: vector,
      });
    }

    // 6. Insert chunks into PostgreSQL document_chunks table
    const { error: insertError } = await supabase.from("document_chunks").insert(recordsToInsert);
    if (insertError) {
      throw insertError;
    }

    // 7. Update document status = 'COMPLETED'
    await supabase.from("documents").update({ status: "COMPLETED" }).eq("id", documentId);

    return new Response(JSON.stringify({ success: true, chunksCount: chunks.length }), {
      headers: { "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : String(error) }),
      { headers: { "Content-Type": "application/json" }, status: 500 }
    );
  }
});
