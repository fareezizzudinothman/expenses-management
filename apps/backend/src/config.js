// Checks all settings (environment variables) before the app starts, so a mistake is clear at once.
const problems = (env) => {
  const wrong = [];
  const check = (name, ok, hint) => {
    if (!ok(env[name] ?? '')) wrong.push(`${name}: ${hint}`);
  };
  const number = (min, max) => (v) => v === '' || (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max);
  const filled = (v) => v.trim() !== '';

  for (const name of ['POSTGRES_USER', 'POSTGRES_PASSWORD', 'POSTGRES_DB']) check(name, filled, 'is missing');
  check('JWT_SECRET', (v) => filled(v) && !v.startsWith('change_me'), 'set a long random text (openssl rand -hex 32)');
  check('POSTGRES_SCHEMA', (v) => v === '' || /^[a-z_][a-z0-9_]*$/.test(v), 'only small letters, digits and _');
  check('POSTGRES_PORT', number(1, 65535), 'must be a port number');
  check('PORT', number(1, 65535), 'must be a port number');
  check('AUTH_LIMIT', number(1, 100000), 'must be a number from 1');
  check('TRUST_PROXY_HOPS', number(0, 5), 'must be a number from 0 to 5');
  check('REGISTER_LIMIT', number(1, 100000), 'must be a number from 1');
  check('REGISTRATION', (v) => ['', 'open', 'after_admin', 'closed'].includes(v), 'must be open, after_admin or closed');
  check('RATES_URL', (v) => v === '' || /^https?:\/\//.test(v), 'must start with http:// or https://');
  check(
    'APP_TZ',
    (v) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: v || 'UTC' });
        return true;
      } catch {
        return false;
      }
    },
    'is not a known time zone, such as Asia/Kuala_Lumpur',
  );
  return wrong;
};

// Names the wrong settings, never their values.
function checkConfig() {
  const wrong = problems(process.env);
  if (!wrong.length) return;
  console.error(`The app cannot start. Wrong settings:\n- ${wrong.join('\n- ')}`);
  process.exit(1);
}

module.exports = { problems, checkConfig };
