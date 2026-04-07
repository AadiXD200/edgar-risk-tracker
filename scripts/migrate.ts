import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { query, closeDb } from '../src/db/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runMigrations() {
  const migrationFile = join(__dirname, '../src/db/migrations/001_initial.sql');
  const sql = readFileSync(migrationFile, 'utf-8');

  // Split by semicolons and execute each statement
  const statements = sql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const statement of statements) {
    try {
      await query(statement);
      console.log('Executed:', statement.substring(0, 50) + '...');
    } catch (error) {
      console.error('Error executing statement:', statement.substring(0, 50));
      console.error(error);
      throw error;
    }
  }

  console.log('Migrations completed successfully');
  await closeDb();
}

runMigrations().catch((error) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
