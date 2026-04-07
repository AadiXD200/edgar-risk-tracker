import { secHttp } from './secHttp.js';

// The subset of XBRL us-gaap metrics we care about
const TRACKED_METRICS = [
  'Revenues',
  'RevenueFromContractWithCustomerExcludingAssessedTax',
  'GrossProfit',
  'OperatingExpenses',
  'OperatingIncomeLoss',
  'NetIncomeLoss',
  'ResearchAndDevelopmentExpense',
  'LongTermDebt',
  'CashAndCashEquivalentsAtCarryingValue',
  'EarningsPerShareDiluted',
  'CommonStockValue',
] as const;

export type MetricName = typeof TRACKED_METRICS[number] | string;

export interface FinancialMetric {
  cik: string;
  fiscalYear: number;
  metricName: string;
  value: number;
  unit: string;
  filedAt: string; // ISO date
}

interface XBRLFact {
  label: string;
  description: string;
  units: Record<string, Array<{
    end: string;
    val: number;
    accn: string;
    fy: number;
    fp: string;
    form: string;
    filed: string;
    frame?: string;
  }>>;
}

interface XBRLFactsResponse {
  cik: number;
  entityName: string;
  facts: {
    'us-gaap'?: Record<string, XBRLFact>;
    dei?: Record<string, XBRLFact>;
  };
}

/**
 * Fetch and normalise XBRL financial metrics for a company.
 * Returns annual (10-K) metrics only, one entry per fiscal year per metric.
 */
export async function fetchFinancialMetrics(cik: string): Promise<FinancialMetric[]> {
  const paddedCik = cik.padStart(10, '0');
  const url = `https://data.sec.gov/api/xbrl/companyfacts/CIK${paddedCik}.json`;

  const data = await secHttp.getJson<XBRLFactsResponse>(url);
  const usGaap = data.facts?.['us-gaap'] ?? {};

  const metrics: FinancialMetric[] = [];

  for (const metricName of TRACKED_METRICS) {
    const fact = usGaap[metricName];
    if (!fact) continue;

    // Get annual USD values only
    const usdFacts = fact.units?.['USD'] ?? [];
    const annualFacts = usdFacts.filter(
      (f) => f.form === '10-K' && f.fp === 'FY' && f.fy != null
    );

    // Deduplicate by fiscal year — keep the most recently filed entry
    const byYear = new Map<number, typeof annualFacts[0]>();
    for (const f of annualFacts) {
      const existing = byYear.get(f.fy);
      if (!existing || f.filed > existing.filed) {
        byYear.set(f.fy, f);
      }
    }

    for (const [year, f] of byYear) {
      metrics.push({
        cik,
        fiscalYear: year,
        metricName,
        value: f.val,
        unit: 'USD',
        filedAt: f.filed,
      });
    }
  }

  return metrics;
}
