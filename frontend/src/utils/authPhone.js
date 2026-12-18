/** Login and registration accept mainland China mobile numbers only. */
export function mainlandPhoneDigits(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("0086") && digits.length === 15) digits = digits.slice(4);
  else if (digits.startsWith("86") && digits.length === 13) digits = digits.slice(2);
  return digits;
}

export function isMainlandMobile(value) {
  return /^1[3-9]\d{9}$/.test(mainlandPhoneDigits(value));
}

export function normalizeMainlandMobile(value) {
  const digits = mainlandPhoneDigits(value);
  return isMainlandMobile(digits) ? `+86${digits}` : "";
}
