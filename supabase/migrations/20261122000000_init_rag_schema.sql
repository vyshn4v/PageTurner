-- Enable Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";

-- Users Table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    username TEXT,
    password_hash TEXT,
    google_id TEXT UNIQUE,
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Documents Table
CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
    filename TEXT NOT NULL,
    file_path TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INT NOT NULL,
    status TEXT DEFAULT 'PENDING_UPLOAD', -- PENDING_UPLOAD, PROCESSING, COMPLETED, FAILED
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Document Chunks Table (Vectors)
CREATE TABLE IF NOT EXISTS document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE NOT NULL,
    chunk_index INT NOT NULL,
    content TEXT NOT NULL,
    embedding vector(768) NOT NULL, -- 768 dimensions for Gemini text-embedding-004
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Fast Vector Search Index (HNSW, Cosine Distance)
CREATE INDEX IF NOT EXISTS document_chunks_embedding_idx 
ON document_chunks USING hnsw (embedding vector_cosine_ops);

-- User tenant isolation index
CREATE INDEX IF NOT EXISTS documents_user_id_idx ON documents(user_id);
CREATE INDEX IF NOT EXISTS document_chunks_doc_id_idx ON document_chunks(document_id);

-- Stored RPC Function for Tenant-Isolated Vector Retrieval
CREATE OR REPLACE FUNCTION match_document_chunks(
    p_document_id UUID,
    p_user_id UUID,
    p_query_embedding vector(768),
    p_match_count INT DEFAULT 5
) RETURNS TABLE (
    id UUID,
    chunk_index INT,
    content TEXT,
    similarity FLOAT
) LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY
    SELECT
        dc.id,
        dc.chunk_index,
        dc.content,
        1 - (dc.embedding <=> p_query_embedding) AS similarity
    FROM document_chunks dc
    JOIN documents d ON d.id = dc.document_id
    WHERE dc.document_id = p_document_id
      AND d.user_id = p_user_id
      AND dc.embedding IS NOT NULL
      AND d.status = 'COMPLETED'
    ORDER BY dc.embedding <=> p_query_embedding
    LIMIT p_match_count;
END;
$$;
