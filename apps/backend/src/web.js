// Sends the built React pages, with the security headers of the whole app.
const express = require('express');
const path = require('path');

const DIR = path.join(__dirname, '../public'); // made by the Dockerfile
const HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; " +
    "manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

const securityHeaders = (_req, res, next) => {
  res.set(HEADERS);
  next();
};

const pages = express.Router();
// These names contain a code that changes with the content, so browsers may keep them.
pages.use('/assets', express.static(path.join(DIR, 'assets'), { immutable: true, maxAge: '1y', index: false, redirect: false }));
// The service worker must always be checked, or phones stay on an old version.
pages.get('/sw.js', (_req, res, next) => {
  res.set('Cache-Control', 'no-cache');
  next();
});
pages.use(express.static(DIR, { redirect: false }));
// Every other address is a page of the React app. A missing file must stay a 404.
pages.get('*', (req, res) => {
  if (req.path.startsWith('/assets/') || req.path === '/sw.js') return res.status(404).type('text').send('Not found');
  res.sendFile(path.join(DIR, 'index.html'));
});

module.exports = { securityHeaders, pages };
