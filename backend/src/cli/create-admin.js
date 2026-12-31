// Makes the first account (the admin) on a server where registration is closed. Works only while there are no accounts.
//   docker exec -it expenses-management-app node src/cli/create-admin.js
// Without a terminal it reads three lines: username, password, password again.
require('../config').checkConfig();
const readline = require('readline');
const { Writable } = require('stream');
const pool = require('../db');
const { createFirstAdmin } = require('../auth');

const MESSAGES = {
  invalid_username: 'The username needs 3 to 30 characters: a-z, 0-9, _ . or -',
  weak_password: 'The password needs at least 6 characters.',
  registration_closed: 'There is an account already. The admin adds other people in Settings > Users.',
};

async function ask() {
  const terminal = !!process.stdin.isTTY;
  let hidden = false;
  const output = new Writable({
    write(chunk, _enc, done) {
      if (!hidden) process.stdout.write(chunk);
      done();
    },
  });
  const rl = readline.createInterface({ input: process.stdin, output, terminal });
  const lines = rl[Symbol.asyncIterator]();
  const answers = [];
  for (const [question, secret] of [
    ['Username: ', false],
    ['Password (not shown): ', true],
    ['Password again: ', true],
  ]) {
    if (terminal) process.stdout.write(question);
    hidden = secret;
    answers.push((await lines.next()).value ?? '');
    hidden = false;
    if (terminal && secret) process.stdout.write('\n');
  }
  rl.close();
  return answers;
}

(async () => {
  const [username, password, again] = await ask();
  if (password !== again) throw new Error('The two passwords are not the same.');
  const u = await createFirstAdmin({ username, password });
  console.log(`The admin "${u.username}" was made. You can log in now.`);
})()
  .catch((e) => {
    console.error(MESSAGES[e.message] || e.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
