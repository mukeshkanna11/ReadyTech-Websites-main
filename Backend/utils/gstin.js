// utils/gstin.js — Indian GSTIN format + checksum validation.
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const normalizeGstin = (value) => (typeof value === "string" ? value.replace(/\s+/g, "").toUpperCase() : "");

/** True if `value` is a structurally valid GSTIN with a correct check digit. */
export function isValidGstin(value) {
  const gstin = normalizeGstin(value);
  if (!GSTIN_RE.test(gstin)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = CHARS.indexOf(gstin[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36] === gstin[14];
}
