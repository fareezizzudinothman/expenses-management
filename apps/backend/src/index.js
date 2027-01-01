require('./config').checkConfig(); // first: stops with a clear message if a setting is wrong
const app = require('./app');
const pool = require('./db');
const { generateAll } = require('./recurring');

// No automatic migrations: database changes are applied by hand as SQL patches (see README).
async function tick() {
  await generateAll().catch((e) => console.error('fixed items', e.message));
  // photos scanned but never saved with a transaction
  await pool
    .query("DELETE FROM receipts WHERE transaction_id IS NULL AND created_at < NOW() - interval '1 day'")
    .catch((e) => console.error('receipts cleanup', e.message));
}

const PORT = Number(process.env.PORT || 4004);
const server = app.listen(PORT, () => {
  console.log('API listening on', PORT);
  tick();
});
const timer = setInterval(tick, 10 * 60 * 1000); // picks up the 1st of the month, and months missed while the server was off

for (const signal of ['SIGTERM', 'SIGINT'])
  process.on(signal, () => {
    clearInterval(timer);
    server.close(() => pool.end().finally(() => process.exit(0)));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 8000).unref();
  });
