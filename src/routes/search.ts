import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { generateEmbedding } from '../services/embeddings/embeddingService.js';
import { query } from '../db/index.js';

const searchSchema = z.object({
  query: z.string().min(1).max(500),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

interface SearchResult {
  cik: string;
  ticker: string | null;
  name: string | null;
  filedAt: string;
  excerpt: string;
  similarity: number;
}

const searchRoutes: FastifyPluginAsync = async (fastify) => {

  // POST /api/v1/search
  // Semantic search across all stored risk factor sections using pgvector
  fastify.post('/', async (request, reply) => {
    const parse = searchSchema.safeParse(request.body);
    if (!parse.success) {
      return reply.status(400).send({ error: 'Invalid request', details: parse.error.errors });
    }

    const { query: queryText, limit } = parse.data;

    try {
      // Embed the search query
      const embedding = await generateEmbedding(queryText);
      const embeddingStr = `[${embedding.join(',')}]`;

      // Find the closest filing sections by cosine distance
      const results = await query<{
        cik: string;
        ticker: string | null;
        name: string | null;
        filed_at: string;
        clean_text: string;
        similarity: number;
      }>(
        `SELECT
           c.cik,
           c.ticker,
           c.name,
           f.filed_at::text,
           LEFT(fs.clean_text, 500) AS clean_text,
           1 - (fs.embedding <=> $1::vector) AS similarity
         FROM filing_sections fs
         JOIN filings f ON fs.filing_id = f.id
         JOIN companies c ON f.cik = c.cik
         WHERE fs.embedding IS NOT NULL
         ORDER BY fs.embedding <=> $1::vector
         LIMIT $2`,
        [embeddingStr, limit]
      );

      const hits: SearchResult[] = results.rows.map((r) => ({
        cik: r.cik,
        ticker: r.ticker,
        name: r.name,
        filedAt: r.filed_at,
        excerpt: r.clean_text,
        similarity: Math.round(r.similarity * 1000) / 1000,
      }));

      return reply.send({ query: queryText, results: hits });
    } catch (err) {
      // pgvector not installed or embeddings not yet generated
      return reply.status(503).send({
        error: 'Semantic search unavailable',
        message: 'Embeddings not yet generated or pgvector extension not installed',
      });
    }
  });
};

export default searchRoutes;
