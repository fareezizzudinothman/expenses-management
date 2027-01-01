// DB connection pool. Credentials come from database/connection/db.env (gitignored).
const { Pool, types } = require('pg');
types.setTypeParser(1082, (v) => v); // keep DATE as 'YYYY-MM-DD' string

// All tables live in one named schema (POSTGRES_SCHEMA), not in "public".
const schema = process.env.POSTGRES_SCHEMA || 'expenses_01';
if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('POSTGRES_SCHEMA must be lowercase letters, digits or _');

const pool = new Pool({
  host: process.env.POSTGRES_HOST || 'postgres',
  port: Number(process.env.POSTGRES_PORT || 5432),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
  options: `-c search_path=${schema}`,
});
pool.on('error', (e) => console.error('db connection', e.message)); // a dropped idle connection must not stop the app

// Runs fn(client) inside one transaction.
async function inTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

module.exports = pool;
module.exports.schema = schema;
module.exports.inTransaction = inTransaction;
