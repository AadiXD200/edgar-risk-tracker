import { FastifyPluginAsync } from 'fastify';
import * as jobsRepo from '../db/repositories/jobsRepo.js';
import { riskDiffQueue } from '../queue/index.js';

const jobsRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/v1/jobs/:id
  fastify.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const { id } = request.params;

    let job;
    try {
      job = await jobsRepo.getJobById(id);
    } catch (error) {
      // DB not available
      return reply.status(404).send({
        error: 'Job not found',
      });
    }

    if (!job) {
      return reply.status(404).send({
        error: 'Job not found',
      });
    }

    // If job is done, report_id is stored directly in the job payload
    const reportId: string | null =
      job.status === 'done' && job.payload?.reportId
        ? (job.payload.reportId as string)
        : null;

    return reply.send({
      id: job.id,
      type: job.type,
      status: job.status,
      error: job.error,
      created_at: job.createdAt,
      updated_at: job.updatedAt,
      report_id: reportId,
    });
  });
};

export default jobsRoutes;
