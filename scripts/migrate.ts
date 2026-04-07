import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { query, closeDb } from '../src/db/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runMigrations() {
  const migrationsDir = join(__dirname, '../src/db/migrations');
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort(); // alphabetical = numerical order (001, 002, ...)

  for (const file of files) {
    const sql = readFileSync(join(migrationsDir, file), 'utf-8');
    const statements = sql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    console.log(`\nRunning ${file}...`);
    for (const statement of statements) {
      try {
        await query(statement);
        console.log('  ✓', statement.substring(0, 60).replace(/\n/g, ' '));
      } catch (error) {
        // pgvector extension errors are expected if not installed — warn and continue
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes('extension') && msg.includes('vector')) {
          console.warn('  ⚠ pgvector not installed — skipping vector migration (semantic search will be disabled)');
          continue;
        }
        console.error('  ✗', statement.substring(0, 60));
        console.error('   ', msg);
        throw error;
      }
    }
  }

  console.log('\nAll migrations completed successfully.');
  await closeDb();
}

runMigrations().catch((error) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
