-- Risk classifications produced by Gemini LLM
CREATE TABLE IF NOT EXISTS risk_classifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filing_section_id UUID REFERENCES filing_sections(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  categories TEXT[] NOT NULL,
  severity INTEGER NOT NULL CHECK (severity BETWEEN 1 AND 10),
  summary TEXT NOT NULL,
  named_entities JSONB,
  model TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(filing_section_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_risk_classifications_filing_section ON risk_classifications(filing_section_id);
CREATE INDEX IF NOT EXISTS idx_risk_classifications_categories ON risk_classifications USING GIN(categories);
CREATE INDEX IF NOT EXISTS idx_risk_classifications_severity ON risk_classifications(severity);
