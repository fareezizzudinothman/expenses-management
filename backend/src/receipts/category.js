// Suggests a category: first from shops you categorised before, then from common shop names.
const pool = require('../db');

const KEYWORDS = [
  ['Transport', /petronas|shell|caltex|petron|\bbhp\b|touch\s*'?n\s*go|parking|letak kereta|\btol+\b|toll|\blrt\b|\bmrt\b|rapid ?kl/i],
  ['Health', /farmasi|pharmac|guardian|watsons|caring|klinik|clinic|hospital|dental|pergigian/i],
  ['Bills', /\btnb\b|tenaga nasional|syabas|air selangor|indah water|unifi|\bmaxis\b|celcom|\bdigi\b|u mobile|astro/i],
  ['Entertainment', /\bgsc\b|\btgv\b|\bmbo\b|cinema|pawagam|netflix|spotify|bowling|karaoke/i],
  ['Shopping', /mr\.? ?diy|uniqlo|ikea|shopee|lazada|h&m|padini|decathlon|eco ?shop|daiso|popular|\bmph\b|watch|fashion/i],
  [
    'Food',
    /restoran|restaurant|kedai makan|kopitiam|mamak|caf[eé]|coffee|kopi|bakery|\bkfc\b|mcdonald|\bmcd\b|pizza|nasi|burger|starbucks|tealive|\bzus\b|secret recipe|sushi|marrybrown|speedmart|lotus|aeon|mydin|giant|grocer|econsave|7-?eleven|family ?mart|pasar|makan|food|kitchen|bistro|grill|noodle|cuisine|thai|dim sum|steamboat|bbq/i,
  ],
];

module.exports = async function suggestCategory(userId, merchant, text) {
  const cats = (await pool.query("SELECT id, name FROM categories WHERE user_id=$1 AND type='expense'", [userId])).rows;
  const word = (merchant || '').split(/\s+/).find((w) => w.replace(/\W/g, '').length >= 4);
  if (word) {
    const past = await pool.query(
      `SELECT category_id FROM transactions WHERE user_id=$1 AND type='expense' AND note ILIKE $2
       GROUP BY category_id ORDER BY COUNT(*) DESC LIMIT 1`,
      [userId, `%${word.replace(/[%_\\]/g, '')}%`],
    );
    if (past.rows[0]) return past.rows[0].category_id;
  }
  const hay = `${merchant || ''}\n${String(text || '')
    .split('\n')
    .slice(0, 8)
    .join('\n')}`;
  for (const [name, re] of KEYWORDS) {
    if (!re.test(hay)) continue;
    const c = cats.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (c) return c.id;
  }
  return null;
};
