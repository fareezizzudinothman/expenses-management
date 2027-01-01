// AI reader: Claude reads the receipt photo and returns structured fields.
const Anthropic = require('@anthropic-ai/sdk').default;
const { z } = require('zod');
const { betaZodOutputFormat } = require('@anthropic-ai/sdk/helpers/beta/zod');

const MODEL = 'claude-opus-5-5';
const available = () => !!process.env.ANTHROPIC_API_KEY;
let client;

const Receipt = z.object({
  is_receipt: z.boolean().describe('false if the photo is not a receipt or bill'),
  merchant: z.string().nullable().describe('shop or company name, short, as a person would say it'),
  date: z.string().nullable().describe('purchase date as YYYY-MM-DD'),
  total: z.number().nullable().describe('final amount paid, after tax, discounts and rounding'),
  currency: z.string().nullable().describe('ISO 4217 code, e.g. MYR'),
  category: z.string().nullable().describe('one of the given category names, or null if none fits'),
});

async function readClaude(buffers, today, categoryNames) {
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    // Simple extraction: low effort keeps it fast and cheap.
    output_config: { effort: 'low', format: betaZodOutputFormat(Receipt) },
    // If the model declines, the API retries on a fallback model in the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: `You read photos of shop receipts and bills, mostly from Malaysia, for a personal expense tracker.
Dates on Malaysian receipts are usually day first (05/12/2026 is 5 December 2026). Today is ${today}; a receipt is never dated in the future.
The total is what the customer finally paid: after SST, service charge, discounts and rounding, not the cash given or the change.
Prices without a currency sign on a Malaysian receipt are MYR; use the shop's address to tell the currency otherwise ($ in Singapore is SGD).
Several photos are parts of one long receipt, top to bottom: read them together as one receipt. The total is usually near the end.
Pick the category from this list only: ${categoryNames.join(', ')}.`,
    messages: [
      {
        role: 'user',
        content: [
          ...buffers.map((b) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b.toString('base64') } })),
          { type: 'text', text: buffers.length > 1 ? `Read this receipt (${buffers.length} photos, top to bottom).` : 'Read this receipt.' },
        ],
      },
    ],
  });
  if (response.stop_reason === 'refusal') throw new Error('AI reader declined this image');
  const r = response.parsed_output;
  if (!r) throw new Error(`AI reader returned no result (${response.stop_reason})`);
  if (!r.is_receipt) return { merchant: null, date: null, total: null, currency: null, category: null, notReceipt: true };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') && r.date <= today ? r.date : null;
  const currency = /^[A-Za-z]{3}$/.test(r.currency || '') ? r.currency.toUpperCase() : null;
  return { merchant: r.merchant?.slice(0, 60) || null, date, total: r.total > 0 ? r.total : null, currency, category: r.category };
}

module.exports = { readClaude, available, MODEL };
