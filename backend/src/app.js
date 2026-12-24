require('express-async-errors');
const express = require('express');
const pool = require('./db');
const { router: authRouter, requireAuth, requireAdmin } = require('./auth');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // one nginx in front: rate limits see the visitor's IP, not nginx's
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ type: 'text/csv', limit: '10mb' }));

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'up' });
  } catch {
    res.status(503).json({ status: 'error', db: 'down' });
  }
});

app.use('/api/auth', authRouter);
app.use('/api/categories', requireAuth, require('./routes/categories'));
app.use('/api/transactions', requireAuth, require('./routes/transactions'));
app.use('/api/recurring', requireAuth, require('./routes/recurring'));
app.use('/api/budgets', requireAuth, require('./routes/budgets'));
app.use('/api/savings', requireAuth, require('./routes/savings'));
app.use('/api/dashboard', requireAuth, require('./routes/dashboard'));
app.use('/api/receipts', requireAuth, require('./routes/receipts'));
app.use('/api/settings', requireAuth, require('./routes/settings'));
app.use('/api/data', requireAuth, require('./routes/data'));
app.use('/api/users', requireAuth, requireAdmin, require('./routes/users'));
app.use('/api/backup', requireAuth, requireAdmin, require('./routes/backup'));
app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));

app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.expose && err.status) {
    // Our own codes are translated by the app; body-parser errors (bad JSON, too large) get a general one.
    const own = /^[a-z_]+$/.test(err.message);
    return res.status(err.status).json({ error: own ? err.message : err.status === 413 ? 'too_large' : 'invalid_input' });
  }
  console.error(err);
  res.status(500).json({ error: 'server_error' });
});

module.exports = app;
