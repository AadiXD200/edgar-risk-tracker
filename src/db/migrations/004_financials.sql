-- Financial metrics pulled from SEC XBRL Facts API
CREATE TABLE IF NOT EXISTS financial_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cik TEXT NOT NULL REFERENCES companies(cik) ON DELETE CASCADE,
  fiscal_year INTEGER NOT NULL,
  metric_name TEXT NOT NULL,
  value NUMERIC,
  unit TEXT,
  filed_at DATE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(cik, fiscal_year, metric_name)
);

CREATE INDEX IF NOT EXISTS idx_financial_metrics_cik ON financial_metrics(cik);
CREATE INDEX IF NOT EXISTS idx_financial_metrics_year ON financial_metrics(fiscal_year);
CREATE INDEX IF NOT EXISTS idx_financial_metrics_metric ON financial_metrics(metric_name);
