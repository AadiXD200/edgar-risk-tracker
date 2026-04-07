-- Enable pgvector extension for semantic similarity search
CREATE EXTENSION IF NOT EXISTS vector;

-- Add embedding column to filing_sections (384-dim from all-MiniLM-L6-v2)
ALTER TABLE filing_sections ADD COLUMN IF NOT EXISTS embedding vector(384);

-- IVFFlat index for fast approximate nearest-neighbour search
-- lists=100 is a good default for up to ~1M rows
CREATE INDEX IF NOT EXISTS idx_filing_sections_embedding
  ON filing_sections USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);
