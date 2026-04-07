import type { FinancialMetric } from '../sec/xbrlService.js';
import type { RiskDiffReport } from '../../types/index.js';

export interface CorrelationHint {
  riskSummary: string;
  riskType: 'new' | 'changed' | 'removed';
  metricName: string;
  yearBefore: number | null;
  yearAfter: number | null;
  valueBefore: number | null;
  valueAfter: number | null;
  pctChange: number | null; // null if yearBefore value is 0 or missing
}

// Human-readable names for metric keys
const METRIC_LABELS: Record<string, string> = {
  Revenues: 'Revenue',
  RevenueFromContractWithCustomerExcludingAssessedTax: 'Revenue',
  GrossProfit: 'Gross Profit',
  OperatingExpenses: 'Operating Expenses',
  OperatingIncomeLoss: 'Operating Income',
  NetIncomeLoss: 'Net Income',
  ResearchAndDevelopmentExpense: 'R&D Spend',
  LongTermDebt: 'Long-Term Debt',
  CashAndCashEquivalentsAtCarryingValue: 'Cash & Equivalents',
  EarningsPerShareDiluted: 'EPS (Diluted)',
};

/**
 * For each new/changed risk in the report, find whether key financial metrics
 * shifted materially in the fiscal year following the filing.
 */
export function correlateRiskChanges(
  report: RiskDiffReport,
  metrics: FinancialMetric[]
): CorrelationHint[] {
  const latestYear = new Date(report.filings.latest.filedAt).getFullYear();
  const hints: CorrelationHint[] = [];

  // Build a lookup: metricName → Map<year, value>
  const metricByYear = new Map<string, Map<number, number>>();
  for (const m of metrics) {
    if (!metricByYear.has(m.metricName)) metricByYear.set(m.metricName, new Map());
    metricByYear.get(m.metricName)!.set(m.fiscalYear, m.value);
  }

  const riskItems = [
    ...report.newItems.map((r) => ({ ...r, type: 'new' as const })),
    ...report.changedItems.map((r) => ({ ...r, type: 'changed' as const })),
    ...report.removedItems.map((r) => ({ ...r, type: 'removed' as const })),
  ];

  // Only examine metrics that are likely correlated with the risk type
  const metricsToCheck = [
    'Revenues',
    'NetIncomeLoss',
    'ResearchAndDevelopmentExpense',
    'LongTermDebt',
    'OperatingExpenses',
  ];

  for (const risk of riskItems) {
    for (const metricName of metricsToCheck) {
      const yearMap = metricByYear.get(metricName);
      if (!yearMap) continue;

      const valueBefore = yearMap.get(latestYear) ?? null;
      const valueAfter = yearMap.get(latestYear + 1) ?? null;

      // Only report if we have data for the year after and there's meaningful change
      if (valueAfter === null) continue;

      const pctChange =
        valueBefore !== null && valueBefore !== 0
          ? ((valueAfter - valueBefore) / Math.abs(valueBefore)) * 100
          : null;

      // Only surface correlations with >5% change
      if (pctChange === null || Math.abs(pctChange) < 5) continue;

      hints.push({
        riskSummary: risk.titleGuess.substring(0, 200),
        riskType: risk.type,
        metricName: METRIC_LABELS[metricName] ?? metricName,
        yearBefore: valueBefore !== null ? latestYear : null,
        yearAfter: latestYear + 1,
        valueBefore,
        valueAfter,
        pctChange: Math.round(pctChange * 10) / 10,
      });
    }
  }

  return hints;
}
