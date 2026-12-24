// Free reader: Tesseract text recognition on the server (English + Malay).
const { spawn } = require('child_process');
const crypto = require('crypto');
const sharp = require('sharp');
const parseReceipt = require('./parse');

// At most two Tesseract jobs at a time; the rest wait, so many scans cannot overload the server.
let running = 0;
const waiting = [];
async function ocr(image, psm) {
  if (running >= 2) await new Promise((go) => waiting.push(go));
  else running++;
  try {
    return await tesseract(image, psm);
  } finally {
    if (waiting.length)
      waiting.shift()(); // hands its place to the next one
    else running--;
  }
}

function tesseract(image, psm) {
  return new Promise((resolve, reject) => {
    const p = spawn('tesseract', ['stdin', 'stdout', '-l', 'eng+msa', '--psm', String(psm)]);
    let out = '',
      err = '';
    const timer = setTimeout(() => p.kill('SIGKILL'), 45000);
    p.stdout.on('data', (c) => (out += c));
    p.stderr.on('data', (c) => (err += c));
    p.on('error', reject);
    p.on('close', (code) => {
      clearTimeout(timer);
      code === 0 ? resolve(out) : reject(new Error('tesseract failed: ' + err.slice(0, 200)));
    });
    p.stdin.on('error', () => {}); // tesseract stopped early: 'close' reports it
    p.stdin.end(image);
  });
}

// Grey, enlarged when small, and contrast evened out area by area (CLAHE) so shadows and faded print
// on phone photos of thermal paper still read.
async function prepare(buffer) {
  const img = sharp(buffer).rotate();
  const { width, height } = await img.metadata();
  const grow = Math.max(width, height) < 2400 ? 2 : 1;
  return img
    .resize(width * grow, null, { kernel: 'lanczos3' })
    .grayscale()
    .clahe({ width: 64, height: 64, maxSlope: 3 })
    .png()
    .toBuffer();
}

// Adding a second photo of a long receipt reads all photos again; remember recent results so each photo is read once.
const recent = new Map();
async function readPhoto(buffer) {
  const id = crypto.createHash('sha1').update(buffer).digest('hex');
  if (!recent.has(id)) {
    const image = await prepare(buffer);
    recent.set(id, await Promise.all([ocr(image, 6), ocr(image, 11)]));
    if (recent.size > 30) recent.delete(recent.keys().next().value);
  }
  return recent.get(id);
}

const RANK = { total: 3, subtotal: 2, guess: 1 };

// Reads one or more photos of the same receipt (top to bottom). Each photo is read twice:
// as a block of text (keeps lines together) and as scattered text (finds a lone "Total" on the right).
module.exports = async function readFree(buffers, today) {
  const block = [],
    sparse = [];
  for (const buffer of buffers) {
    const [a, b] = await readPhoto(buffer);
    block.push(a);
    sparse.push(b);
  }
  const A = block.join('\n'),
    B = sparse.join('\n');
  const ra = parseReceipt(A, today, B),
    rb = parseReceipt(B, today, A);
  const t = (RANK[rb.totalBy] || 0) > (RANK[ra.totalBy] || 0) ? rb : ra;
  return {
    merchant: ra.merchant ?? rb.merchant,
    date: ra.date ?? rb.date,
    total: t.total,
    totalBy: t.totalBy,
    currency: ra.currency ?? rb.currency,
    category: null,
    text: A,
  };
};
