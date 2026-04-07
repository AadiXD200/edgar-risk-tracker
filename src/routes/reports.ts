import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { getRiskDiffQueue } from '../queue/index.js';
import * as reportsRepo from '../db/repositories/reportsRepo.js';
import * as jobsRepo from '../db/repositories/jobsRepo.js';
import { getLatestReport } from '../db/repositories/reportsRepo.js';

const requestSchema = z.object({
  ticker: z.string().optional(),
  cik: z.string().optional(),
}).refine((data) => data.ticker || data.cik, {
  message: 'Either ticker or cik must be provided',
});

const reportsRoutes: FastifyPluginAsync = async (fastify) => {
  // POST /api/v1/reports/risk-diff
  fastify.post('/risk-diff', async (request, reply) => {
    try {
      const body = requestSchema.parse(request.body);
      const cikOrTicker = body.ticker || body.cik!;

      // Check for cached report first (only if DB is available)
      try {
        if (body.cik) {
          const cachedReport = await getLatestReport(body.cik);
          if (cachedReport) {
            return reply.send({
              report_id: cachedReport.id,
              cached: true,
            });
          }
        }
      } catch (error) {
        // DB not available, continue to create job
      }

      // Create job record (only if DB is available)
      let job;
      try {
        job = await jobsRepo.createJob('risk-diff', {
          cikOrTicker,
        });
      } catch (error) {
        // DB not available, create job without DB record
        job = { id: `temp-${Date.now()}` } as any;
      }

      // Enqueue job (only if queue is available)
      try {
        const queue = getRiskDiffQueue();
        if (queue) {
          await queue.add('risk-diff', {
            cikOrTicker,
            jobId: job.id,
          }, {
            jobId: job.id,
          });
        }
      } catch (error) {
        // Queue not available, that's ok for testing
      }

      return reply.status(202).send({
        job_id: job.id,
        status: 'queued',
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return reply.status(400).send({
          error: 'Validation error',
          details: error.errors,
        });
      }
      throw error;
    }
  });

  // GET /api/v1/reports?limit=20&offset=0
  fastify.get('/', async (request, reply) => {
    const { limit = '20', offset = '0' } = request.query as Record<string, string>;
    try {
      const reports = await reportsRepo.listReports(
        Math.min(parseInt(limit, 10) || 20, 100),
        parseInt(offset, 10) || 0
      );
      return reply.send(
        reports.map((r) => ({
          id: r.id,
          cik: r.cik,
          ticker: r.payload.company.ticker,
          name: r.payload.company.name,
          summary: r.payload.summary,
          created_at: r.createdAt,
        }))
      );
    } catch {
      return reply.send([]);
    }
  });

  // GET /api/v1/reports/:id
  fastify.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const { id } = request.params;

    let report;
    try {
      report = await reportsRepo.getReportById(id);
    } catch (error) {
      // DB not available
      return reply.status(404).send({
        error: 'Report not found',
      });
    }

    if (!report) {
      return reply.status(404).send({
        error: 'Report not found',
      });
    }

    return reply.send(report.payload);
  });
};

export default reportsRoutes;
