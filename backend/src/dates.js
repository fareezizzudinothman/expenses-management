// "Today" and month boundaries follow APP_TZ everywhere on the server.
const TZ = process.env.APP_TZ || 'Asia/Kuala_Lumpur';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const thisMonth = () => today().slice(0, 7);
const addMonth = (m, n) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
};
// Day 31 becomes the last day in shorter months.
const dueDate = (month, day) => {
  const [y, mo] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
};
module.exports = { TZ, today, thisMonth, addMonth, dueDate };
