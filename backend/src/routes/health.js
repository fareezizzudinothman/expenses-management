// live: the program runs (health check of Docker). ready: it can also do its work (checked after a deployment).
// Neither shows details; the reason of "not ready" is only in the log.
const router = require('express').Router();
const fs = require('fs/promises');
const pool = require('../db');

// Every database/script/NNN_*.sql that this version needs. Add the new one here together with its SQL file.
const PATCHES = ['001_init', '002_custom_theme', '003_savings', '004_schema_patches'];
const TABLES = ['users', 'categories', 'recurring', 'transactions', 'budgets', 'receipts', 'app_settings', 'savings'];

async function check() {
  const { rows } = await pool.query('SELECT name FROM schema_patches');
  const missing = PATCHES.filter((p) => !rows.some((r) => r.name === p));
  if (missing.length) throw new Error(`SQL changes not applied: ${missing.join(', ')}`);
  // Fails if a table does not exist or the app has no right to read it. Reads no rows.
  await pool.query(`SELECT ${TABLES.map((t) => `(SELECT 1 FROM ${t} LIMIT 0)`).join(', ')}`);
  await fs.access(process.env.MIGRATION_DIR || '/app/migration', fs.constants.W_OK);
}

router.get('/live', (_req, res) => res.json({ status: 'ok' }));

router.get('/ready', async (_req, res) => {
  try {
    await check();
    res.json({ status: 'ok' });
  } catch (e) {
    console.error('not ready:', e.message);
    res.status(503).json({ status: 'not_ready' });
  }
});

module.exports = { router, PATCHES };
