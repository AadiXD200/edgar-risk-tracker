-- Multi-year risk lifecycle tracking
CREATE TABLE IF NOT EXISTS risk_timelines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cik TEXT NOT NULL REFERENCES companies(cik) ON DELETE CASCADE,
  chunk_fingerprint TEXT NOT NULL,
  first_seen DATE NOT NULL,
  last_seen DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'removed', 'evolved')),
  categories TEXT[],
  severity INTEGER,
  evolution JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(cik, chunk_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_risk_timelines_cik ON risk_timelines(cik);
CREATE INDEX IF NOT EXISTS idx_risk_timelines_status ON risk_timelines(status);
CREATE INDEX IF NOT EXISTS idx_risk_timelines_categories ON risk_timelines USING GIN(categories);
