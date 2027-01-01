// Database dump for server migration. Admin only. Files live in database/migration/. Restoring is manual.
const router = require('express').Router();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const { spawn } = require('child_process');
const { schema } = require('../db');
const { TZ } = require('../dates');
const { fail } = require('../validate');

const DIR = process.env.MIGRATION_DIR || '/app/migration';
const NAME = /^backup_\d{8}_\d{6}(_[0-9a-f]{4})?\.sql$/;
const file = (req) => {
  if (!NAME.test(req.params.name)) throw fail('not_found', 404);
  const f = path.join(DIR, req.params.name);
  if (!fs.existsSync(f)) throw fail('not_found', 404);
  return f;
};

router.get('/', (_req, res) => {
  const files = fs
    .readdirSync(DIR)
    .filter((f) => NAME.test(f))
    .sort()
    .reverse()
    .map((name) => {
      const s = fs.statSync(path.join(DIR, name));
      return { name, size: s.size, created: s.mtime };
    });
  res.json(files);
});

router.post('/', async (_req, res) => {
  const stamp = new Date().toLocaleString('sv-SE', { timeZone: TZ }).replace(/[-:]/g, '').replace(' ', '_');
  const name = `backup_${stamp}_${crypto.randomBytes(2).toString('hex')}.sql`;
  const out = path.join(DIR, name);
  const part = `${out}.part`; // renamed when complete, so a broken dump never shows in the list
  try {
    const p = spawn(
      'pg_dump',
      [
        '--clean',
        '--if-exists',
        '--no-owner',
        '--no-privileges',
        '-n',
        schema,
        '-h',
        process.env.POSTGRES_HOST || 'postgres',
        '-p',
        process.env.POSTGRES_PORT || '5432',
        '-U',
        process.env.POSTGRES_USER,
        process.env.POSTGRES_DB,
      ],
      { env: { PATH: process.env.PATH, PGPASSWORD: process.env.POSTGRES_PASSWORD }, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let err = '';
    p.stderr.on('data', (c) => (err += c));
    const closed = new Promise((ok, no) => {
      p.on('error', no);
      p.on('close', (code) => (code === 0 ? ok() : no(new Error(`pg_dump failed: ${err}`))));
    });
    await Promise.all([closed, pipeline(p.stdout, fs.createWriteStream(part, { flags: 'wx', mode: 0o600 }))]);
    fs.renameSync(part, out);
  } catch (e) {
    console.error('backup:', e.message);
    fs.rmSync(part, { force: true });
    throw fail('backup_failed', 500);
  }
  res.json({ name });
});

router.get('/:name', (req, res) => res.download(file(req)));

router.delete('/:name', (req, res) => {
  fs.rmSync(file(req));
  res.json({ ok: true });
});

module.exports = router;
