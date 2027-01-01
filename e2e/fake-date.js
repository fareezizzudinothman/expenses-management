// Loaded before the app by screenshots.sh: the app thinks it is DEMO_DATE, so the month in the pictures is never empty.
const Real = Date;
const shift = new Real(process.env.DEMO_DATE).getTime() - Real.now();
globalThis.Date = class extends Real {
  constructor(...a) {
    if (a.length) super(...a);
    else super(Real.now() + shift);
  }
  static now() {
    return Real.now() + shift;
  }
};
