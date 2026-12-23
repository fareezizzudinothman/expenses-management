const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: '.',
  workers: 1, // the tests build on each other's data
  maxFailures: 1,
  timeout: 45000,
  expect: { timeout: 8000 },
  reporter: 'list',
  outputDir: process.env.OUT || 'test-results',
  use: { baseURL: process.env.BASE_URL || 'http://localhost:1101', timezoneId: 'Asia/Kuala_Lumpur', screenshot: 'only-on-failure', actionTimeout: 8000 },
});
