import { GoogleGenerativeAI } from '@google/generative-ai';
import { getEnv } from '../../config/env.js';

export const RISK_CATEGORIES = [
  'Cybersecurity',
  'Climate',
  'Litigation',
  'Competition',
  'Macro',
  'Regulatory',
  'Operational',
  'Financial',
  'Geopolitical',
  'AI/Technology',
] as const;

export type RiskCategory = typeof RISK_CATEGORIES[number];

export interface RiskClassification {
  categories: RiskCategory[];
  severity: number;        // 1 (boilerplate) – 10 (material, specific, new)
  summary: string;         // one sentence: what it says and why it matters
  namedEntities: string[]; // regulators, countries, laws, companies mentioned
}

const SYSTEM_PROMPT = `You are a financial analyst specializing in SEC regulatory filings.
Classify the provided 10-K Risk Factor text and return ONLY a valid JSON object with this exact shape:
{
  "categories": ["<from taxonomy>"],
  "severity": <integer 1-10>,
  "summary": "<one sentence>",
  "namedEntities": ["<entity>"]
}

Taxonomy (use only these values): ${RISK_CATEGORIES.join(', ')}.

Severity guide:
1-3 = boilerplate / generic forward-looking language every company includes
4-6 = real risk, moderately specific
7-8 = material risk with specific details (named regulators, dollar amounts, incidents)
9-10 = existential / highly specific (active litigation with amounts, named breaches)`;

let _client: GoogleGenerativeAI | null = null;

function getClient(): GoogleGenerativeAI {
  if (!_client) {
    const env = getEnv();
    if (!env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not set');
    _client = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  }
  return _client;
}

/**
 * Classify a single risk factor chunk using Gemini.
 * Returns null if GEMINI_API_KEY is not configured or if parsing fails.
 */
export async function classifyRisk(text: string): Promise<RiskClassification | null> {
  const env = getEnv();
  if (!env.GEMINI_API_KEY) return null;

  try {
    const client = getClient();
    const model = client.getGenerativeModel({ model: 'gemini-2.0-flash' });

    const prompt = `${SYSTEM_PROMPT}\n\nRisk factor text:\n${text.substring(0, 2000)}`;
    const result = await model.generateContent(prompt);
    const raw = result.response.text().trim();

    // Strip markdown code fences if Gemini wraps the JSON
    const jsonStr = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
    const parsed = JSON.parse(jsonStr);

    // Validate and normalise
    const categories = (parsed.categories as string[])
      .filter((c): c is RiskCategory => RISK_CATEGORIES.includes(c as RiskCategory));
    const severity = Math.min(10, Math.max(1, Math.round(Number(parsed.severity))));

    return {
      categories: categories.length > 0 ? categories : ['Operational'],
      severity,
      summary: String(parsed.summary || '').substring(0, 500),
      namedEntities: Array.isArray(parsed.namedEntities)
        ? (parsed.namedEntities as string[]).map(String)
        : [],
    };
  } catch {
    return null;
  }
}

/**
 * Classify multiple chunks, returning null entries for any that fail.
 */
export async function classifyRiskBatch(
  texts: string[]
): Promise<(RiskClassification | null)[]> {
  // Sequential to avoid hammering the API
  const results: (RiskClassification | null)[] = [];
  for (const text of texts) {
    results.push(await classifyRisk(text));
  }
  return results;
}
