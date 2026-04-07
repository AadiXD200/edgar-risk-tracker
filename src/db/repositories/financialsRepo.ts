import { query } from '../index.js';
import type { FinancialMetric } from '../../services/sec/xbrlService.js';

export async function upsertFinancialMetrics(metrics: FinancialMetric[]): Promise<void> {
  if (metrics.length === 0) return;
  for (const m of metrics) {
    await query(
      `INSERT INTO financial_metrics (cik, fiscal_year, metric_name, value, unit, filed_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (cik, fiscal_year, metric_name) DO UPDATE SET
         value = EXCLUDED.value,
         unit = EXCLUDED.unit,
         filed_at = EXCLUDED.filed_at`,
      [m.cik, m.fiscalYear, m.metricName, m.value, m.unit, m.filedAt]
    );
  }
}

export async function getFinancialMetrics(cik: string): Promise<FinancialMetric[]> {
  const result = await query<{
    cik: string;
    fiscal_year: number;
    metric_name: string;
    value: string;
    unit: string;
    filed_at: string;
  }>(
    `SELECT cik, fiscal_year, metric_name, value, unit, filed_at
     FROM financial_metrics WHERE cik = $1 ORDER BY fiscal_year, metric_name`,
    [cik]
  );
  return result.rows.map((r) => ({
    cik: r.cik,
    fiscalYear: r.fiscal_year,
    metricName: r.metric_name,
    value: parseFloat(r.value),
    unit: r.unit,
    filedAt: r.filed_at,
  }));
}
