# EDGAR Risk-Change Tracker

API that tracks how a company's disclosed risk factors change year-over-year in their SEC 10-K filings. Give it a ticker and it returns a structured diff — new risks added, risks removed, and risks that changed wording between annual reports.

**Use case:** spot when a company quietly adds an AI liability clause, softens a climate risk disclosure, or drops a lawsuit mention between filings.

```
POST /api/v1/reports/risk-diff  { "ticker": "AAPL" }

→ { newCount: 2, removedCount: 1, changedCount: 5,
    changedItems: [{ titleGuess: "Macroeconomic conditions",
                     diffSnippet: "...supply chain <del>disruptions</del>
                                   <ins>constraints and geopolitical risks</ins>..." }] }
```

## Stack

- **API**: Fastify + TypeScript
- **Queue**: BullMQ + Redis (async job processing)
- **DB**: PostgreSQL (report caching — repeat requests return instantly)
- **Parsing**: Cheerio with 3-method fallback extraction (anchor → TOC → text)
- **Diffing**: diff-match-patch with semantic cleanup
- **SEC compliance**: Bottleneck rate limiter (5 req/s), exponential retry on 429/503

## Features

## Prerequisites

- Node.js 20+
- PostgreSQL 15+
- Redis 7+
- Docker & Docker Compose (optional, for local development)

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Up Environment Variables

Copy `.env.example` to `.env` and configure:

```env
NODE_ENV=development
PORT=8080
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/edgar
REDIS_URL=redis://localhost:6379
SEC_USER_AGENT=EDGARRiskTracker/0.1 (your-email@example.com)
SEC_RATE_LIMIT_RPS=5
SEC_MAX_CONCURRENCY=3
```

**Important:** Update `SEC_USER_AGENT` with your contact information as required by SEC.

### 3. Start Database and Redis (Docker Compose)

```bash
docker-compose -f docker/docker-compose.yml up -d
```

Or manually start PostgreSQL and Redis.

### 4. Run Migrations

```bash
npm run migrate
```

### 5. Start the Server

```bash
# Development (with hot reload)
npm run dev

# Production
npm run build
npm start
```

The server will start on `http://localhost:8080`.

## API Endpoints

### Health Check

```bash
GET /api/v1/health
```

Returns server health status and database/Redis connection status.

### Generate Risk Diff Report

```bash
POST /api/v1/reports/risk-diff
Content-Type: application/json

{
  "ticker": "AAPL"
}
```

or

```json
{
  "cik": "0000320193"
}
```

Returns:
- `202 Accepted` with `job_id` if processing
- `200 OK` with `report_id` if cached

### Get Job Status

```bash
GET /api/v1/jobs/:job_id
```

Returns job status: `queued`, `running`, `done`, or `failed`.

### Get Report

```bash
GET /api/v1/reports/:report_id
```

Returns the risk diff report JSON.

## Example Usage

```bash
# Start a report generation
curl -X POST http://localhost:8080/api/v1/reports/risk-diff \
  -H "Content-Type: application/json" \
  -d '{"ticker":"AAPL"}'

# Check job status
curl http://localhost:8080/api/v1/jobs/<job_id>

# Get report (once job is done)
curl http://localhost:8080/api/v1/reports/<report_id>
```

## Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run with coverage
npm run test:coverage
```

## Architecture

- **API Server**: Fastify with REST endpoints
- **Worker**: BullMQ for async job processing
- **Database**: PostgreSQL for persistence
- **Cache**: Redis for job queue and rate limiting
- **SEC Integration**: Custom HTTP client with rate limiting and retries

## Project Structure

```
src/
  config/          # Environment configuration
  routes/          # API route handlers
  services/
    sec/           # SEC API integration
    parsing/       # HTML parsing and extraction
    diff/          # Diff computation
  db/              # Database connection and repositories
  queue/           # Job queue setup and workers
```

## Known Limitations

- Only supports 10-K filings (not 10-Q, 8-K, etc.)
- Extraction relies on heuristics (may not work for all filing formats)
- Rate limited to 5 requests/second to SEC API
- Requires both latest and prior 10-K filings to exist

## License

MIT
