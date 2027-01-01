// Default categories of a new user.
const DEFAULTS = [
  ['Food', 'expense', '🍔', '#ef4444'],
  ['Transport', 'expense', '🚗', '#f59e0b'],
  ['Bills', 'expense', '💡', '#3b82f6'],
  ['Shopping', 'expense', '🛍️', '#a855f7'],
  ['Health', 'expense', '💊', '#10b981'],
  ['Entertainment', 'expense', '🎬', '#ec4899'],
  ['Other', 'expense', '📦', '#6b7280'],
  ['Salary', 'income', '💰', '#22c55e'],
  ['Bonus', 'income', '🎁', '#14b8a6'],
  ['Other income', 'income', '➕', '#6b7280'],
];

exports.seedCategories = async (client, userId) => {
  for (const [name, type, icon, color] of DEFAULTS)
    await client.query('INSERT INTO categories(user_id,name,type,icon,color) VALUES($1,$2,$3,$4,$5)', [userId, name, type, icon, color]);
};
