---
name: receipt-scan
description: Receipt photos on transactions and reading them into the form (free Tesseract reader or Claude AI reader), including long receipts in several photos and the phone camera button. Use when changing receipt upload, auto-fill, parsing rules, the readers, their setting, or when a scan picks the wrong amount, date or shop.
---

# Receipt scan

A photo of a receipt fills in a new transaction: amount, date, shop name (Note), currency and a suggested category. The photos stay attached to the transaction.

## Flow
1. Browser shrinks the photo to a 1600px JPEG (`apps/frontend/src/receipt.js` `photoToJpeg`).
2. `POST /api/receipts {image, scan, with}` (`apps/backend/src/routes/receipts.js`): checks it is a real JPEG (≤4 MB), stores it unattached, and when `scan` reads it together with the earlier photos `with` (ids, in order, max 4 + this one).
3. `scan(userId, buffers)` (`apps/backend/src/receipts/index.js`) uses the reader in `app_settings.receipt_reader`; the AI reader falls back to the free one (`fallback: 'no_key' | 'ai_failed'`). Returns `{reader, fallback, not_receipt, total_guessed, fields: {amount, tx_date, note, currency, category_id}}`.
4. Form (`apps/frontend/src/pages/Transactions.jsx` `onPhoto`): fills empty fields and fields an earlier scan filled (`auto` ref), never what the user typed. Shows which reader was used, and a warning when `total_guessed`.
5. Saving the transaction sends `receipt_ids` (ordered). `setReceipts` in `routes/transactions.js` attaches them with `position` and deletes photos left out; omitted = unchanged.

## Where things are
| Part | File |
|---|---|
| Tables | `database/script/001_init.sql` (receipts, app_settings) |
| Free reader | `apps/backend/src/receipts/free.js`: sharp (rotate, grey, 2x when small, CLAHE) → tesseract `eng+msa` with `--psm 6` and `--psm 11`; results cached by photo hash |
| Parsing rules | `apps/backend/src/receipts/parse.js`: total (Total/Grand Total/Jumlah line > subtotal > largest amount, `totalBy`), date (ISO, day-first d/m/y, month words EN+BM, never in the future), shop (scored header lines above the address), currency (only if printed: RM, S$/Singapore, US$, THB, Rp) |
| AI reader | `apps/backend/src/receipts/claude.js`: `@anthropic-ai/sdk`, `claude-opus-5-5`, effort `low`, zod structured output, `fallbacks: 'default'` with beta `server-side-fallback-2026-07-01`, checks `stop_reason === 'refusal'`; all photos in one message |
| Category | AI picks from the user's names; else `category.js`: past transactions with the same shop, then keyword map |
| Setting | `apps/backend/src/routes/settings.js` (PUT admin only), Settings page card |
| UI | `apps/frontend/src/Receipt.jsx` (thumbnails, viewer, photo buttons), camera button `CameraButton` in `App.jsx` |
| Cleanup | API timer in `apps/backend/src/index.js` deletes unattached photos older than a day |

## Rules
- `ANTHROPIC_API_KEY` only in `.env`; never ask for it in chat. Without it the AI option is disabled in Settings.
- The AI reader must fall back to the free reader on any error.
- Cash, change, tax, SST, rounding and card lines are never the total.

## Testing
- Parsing rules, quick: `docker compose exec -T api node -e "const p=require('/app/src/receipts/parse.js'); console.log(p('SHOP\nTotal RM 9.50','2026-12-18'))"`
- Real photos: copy a stored photo out (`SELECT encode(data,'base64') FROM receipts WHERE id=N` | base64 -d), `docker compose cp` it into the api container, then `require('/app/src/receipts/free.js')([fs.readFileSync(f)], today)`. Always re-test real photos after changing `free.js` or `parse.js`; synthetic receipts read too easily.
- Long receipt: cut a photo into top/bottom halves; top alone should warn (`total_guessed`), both should give the Total.
- AI reader without a real key: run a small HTTP server in the api container returning a Messages response, set `ANTHROPIC_BASE_URL` and a fake `ANTHROPIC_API_KEY`, call `scan()`; check images, prompt, refusal and 500 → free fallback.
- Browser: Playwright (Docker image `mcr.microsoft.com/playwright:v1.56.0-noble`, `--network host`) with a temporary `zz_` user; delete it afterwards.

## Known limits
- The free reader misses text on curled or tiny parts of a photo (often the date at the bottom); the field then keeps today's date. The AI reader handles these better.
