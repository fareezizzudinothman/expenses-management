const pool = require('../db');
const readFree = require('./free');
const { readClaude, available } = require('./claude');
const suggestCategory = require('./category');
const { today } = require('../dates');

const getReader = async () => (await pool.query("SELECT value FROM app_settings WHERE key='receipt_reader'")).rows[0]?.value || 'free';

// Reads a receipt (one or more photos, top to bottom) with the reader chosen in Settings.
// If the AI reader fails, the free reader is used instead.
async function scan(userId, buffers) {
  const now = today();
  const cats = (await pool.query("SELECT id, name FROM categories WHERE user_id=$1 AND type='expense'", [userId])).rows;
  let reader = await getReader(),
    fallback = null,
    r;
  if (reader === 'claude') {
    if (!available()) fallback = 'no_key';
    else {
      try {
        r = await readClaude(
          buffers,
          now,
          cats.map((c) => c.name),
        );
      } catch (e) {
        console.error('AI receipt reader:', e.message);
        fallback = 'ai_failed';
      }
    }
  }
  if (!r) {
    reader = 'free';
    r = await readFree(buffers, now);
  }
  let category_id = r.category ? cats.find((c) => c.name.toLowerCase() === String(r.category).toLowerCase())?.id : null;
  if (!category_id && !r.notReceipt) category_id = await suggestCategory(userId, r.merchant, r.text);
  return {
    reader,
    fallback,
    not_receipt: !!r.notReceipt,
    // The free reader found no "Total" line and used its best guess: the bottom of the receipt may be missing.
    total_guessed: !!r.total && !!r.totalBy && r.totalBy !== 'total',
    fields: { amount: r.total, tx_date: r.date, note: r.merchant, currency: r.currency, category_id: category_id || null },
  };
}

module.exports = { scan, getReader, claudeAvailable: available };
