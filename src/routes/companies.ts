import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import * as financialsRepo from '../db/repositories/financialsRepo.js';
import { buildTimeline } from '../services/intelligence/timelineBuilder.js';
import { query } from '../db/index.js';

const companiesRoutes: FastifyPluginAsync = async (fastify) => {

  // GET /api/v1/companies/:cik/financials
  fastify.get<{ Params: { cik: string } }>('/:cik/financials', async (request, reply) => {
    const { cik } = request.params;
    try {
      const metrics = await financialsRepo.getFinancialMetrics(cik.padStart(10, '0'));
      // Group by year for easy consumption
      const byYear: Record<number, Record<string, number>> = {};
      for (const m of metrics) {
        if (!byYear[m.fiscalYear]) byYear[m.fiscalYear] = {};
        byYear[m.fiscalYear][m.metricName] = m.value;
      }
      return reply.send({ cik, metrics: byYear });
    } catch {
      return reply.status(404).send({ error: 'Financial data not found for this company' });
    }
  });

  // GET /api/v1/companies/:cik/timeline
  fastify.get<{ Params: { cik: string } }>('/:cik/timeline', async (request, reply) => {
    const { cik } = request.params;
    try {
      // Check if cached in DB first
      const cached = await query<{
        chunk_fingerprint: string;
        first_seen: string;
        last_seen: string;
        status: string;
        categories: string[];
        severity: number | null;
        evolution: string;
      }>(
        `SELECT * FROM risk_timelines WHERE cik = $1 ORDER BY severity DESC NULLS LAST`,
        [cik.padStart(10, '0')]
      );

      if (cached.rows.length > 0) {
        return reply.send({
          cik,
          risks: cached.rows.map((r) => ({
            fingerprint: r.chunk_fingerprint,
            firstSeen: r.first_seen,
            lastSeen: r.last_seen,
            status: r.status,
            categories: r.categories ?? [],
            severity: r.severity,
            evolution: typeof r.evolution === 'string'
              ? JSON.parse(r.evolution)
              : r.evolution,
          })),
        });
      }

      // Build fresh (slow — downloads all 10-Ks)
      const timeline = await buildTimeline(cik.padStart(10, '0'));
      return reply.send(timeline);
    } catch (err) {
      return reply.status(500).send({
        error: 'Failed to build timeline',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  });
};

export default companiesRoutes;
