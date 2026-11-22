---
type: "query"
date: "2026-11-22T10:48:26.508900+00:00"
question: "How does document upload and concurrency work?"
contributor: "graphify"
outcome: "useful"
source_nodes: ["DocumentsController", "DocumentsService", "DatabaseService", "RequestUploadDto", "DocumentStatus"]
---

# Q: How does document upload and concurrency work?

## Answer

Expanded from original query via vocab: [document, upload, concurrency, request, status]. The client calls DocumentsController.requestUpload() which validates size (<5MB) and MIME type. DocumentsService then calls DatabaseService.getUserActiveProcessingDocument(userId) to enforce a single-concurrency lock: if any document is currently UPLOADING or PROCESSING, it rejects with 409 Conflict. If clean, a 60-second signed upload URL is generated and the client uploads directly to Supabase Storage with zero bytes touching Nest.js server memory.

## Outcome

- Signal: useful

## Source Nodes

- DocumentsController
- DocumentsService
- DatabaseService
- RequestUploadDto
- DocumentStatus