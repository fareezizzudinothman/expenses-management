require('express-async-errors');
const express = require('express');
const { router: authRouter, requireAuth, requireAdmin } = require('./auth');
const { securityHeaders, pages } = require('./web');

const app = express();
app.disable('x-powered-by');
// How many proxies are in front (1 on the server): rate limits then see the visitor's IP, not the proxy's.
// 0 = none, so nobody can pretend to have another IP.
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 0));
app.use(securityHeaders);
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ type: 'text/csv', limit: '10mb' }));

app.use('/api/health', require('./routes/health').router);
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
app.use(pages);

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
