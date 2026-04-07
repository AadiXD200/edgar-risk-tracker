-- Initial database schema for EDGAR Risk Tracker

-- Companies table
CREATE TABLE IF NOT EXISTS companies (
  cik TEXT PRIMARY KEY,
  ticker TEXT UNIQUE,
  name TEXT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_companies_ticker ON companies(ticker);

-- Filings table
CREATE TABLE IF NOT EXISTS filings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cik TEXT NOT NULL REFERENCES companies(cik) ON DELETE CASCADE,
  form_type TEXT NOT NULL,
  filed_at DATE NOT NULL,
  accession TEXT UNIQUE NOT NULL,
  primary_doc TEXT NOT NULL,
  sec_url TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_filings_cik ON filings(cik);
CREATE INDEX IF NOT EXISTS idx_filings_form_type ON filings(form_type);
CREATE INDEX IF NOT EXISTS idx_filings_filed_at ON filings(filed_at);
CREATE INDEX IF NOT EXISTS idx_filings_accession ON filings(accession);

-- Filing sections table
CREATE TABLE IF NOT EXISTS filing_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  filing_id UUID NOT NULL REFERENCES filings(id) ON DELETE CASCADE,
  section TEXT NOT NULL,
  raw_html TEXT,
  raw_text TEXT NOT NULL,
  clean_text TEXT NOT NULL,
  chunks_json JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(filing_id, section)
);

CREATE INDEX IF NOT EXISTS idx_filing_sections_filing_id ON filing_sections(filing_id);
CREATE INDEX IF NOT EXISTS idx_filing_sections_section ON filing_sections(section);

-- Reports table
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cik TEXT NOT NULL REFERENCES companies(cik) ON DELETE CASCADE,
  latest_filing_id UUID NOT NULL REFERENCES filings(id) ON DELETE CASCADE,
  prior_filing_id UUID NOT NULL REFERENCES filings(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'RISK_DIFF',
  payload JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_reports_cik ON reports(cik);
CREATE INDEX IF NOT EXISTS idx_reports_type ON reports(type);
CREATE INDEX IF NOT EXISTS idx_reports_latest_filing ON reports(latest_filing_id);
CREATE INDEX IF NOT EXISTS idx_reports_prior_filing ON reports(prior_filing_id);

-- Jobs table (for tracking job status)
CREATE TABLE IF NOT EXISTS jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  payload JSONB NOT NULL,
  error TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_type ON jobs(type);
