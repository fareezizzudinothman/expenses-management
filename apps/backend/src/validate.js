// Input checks shared by the routes. A bad value is always a 400, never a Postgres cast error.
const { z } = require('zod');
const { payment } = require('./payments');

const fail = (code, status = 400) => Object.assign(new Error(code), { status, expose: true });

const realDate = (s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const MAX = 999999999999.99; // NUMERIC(14,2)

const id = z.coerce.number().int().positive().max(2147483647);
const month = z.string().regex(/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/);
const date = z
  .string()
  .regex(/^(19|20|21)\d{2}-\d{2}-\d{2}$/)
  .refine(realDate);
const currency = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/)
  .transform((s) => s.toUpperCase());
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const money = z
  .union([z.number(), z.string().trim().min(1)])
  .pipe(z.coerce.number())
  .transform(round2)
  .pipe(z.number().positive().max(MAX));
const empty = (schema) => z.preprocess((v) => (v === '' || v === null ? undefined : v), schema.optional());
const rate = empty(z.coerce.number().positive().max(9999999999));
const method = (fallback) =>
  z
    .any()
    .optional()
    .transform((v) => payment(v, fallback));
const text = (max) =>
  z.preprocess(
    (v) =>
      String(v ?? '')
        .trim()
        .slice(0, max),
    z.string(),
  );

function parse(schema, value, code = 'invalid_input') {
  const r = schema.safeParse(value ?? {});
  if (!r.success) throw fail(code);
  return r.data;
}
const paramId = (req) => parse(id, req.params.id);

module.exports = { z, fail, parse, paramId, id, month, date, currency, money, rate, method, text, empty, round2, MAX };
