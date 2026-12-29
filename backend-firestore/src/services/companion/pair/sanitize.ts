/**
 * Takes secrets and contact details out of anything a person typed before it reaches a model, a log or
 * the memory. The browser never sends form values here; this is for what someone types into the
 * question box by mistake.
 */
const RULES: [RegExp, string][] = [
  [/\b(?:eyJ[\w-]+\.[\w-]+\.[\w-]+|AIza[\w-]{20,}|sk-[\w-]{16,}|gh[pousr]_\w{20,}|AKIA[A-Z0-9]{12,}|rzp_(?:live|test)_\w+|Bearer\s+\S{12,})/gi, '[secret removed]'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email removed]'],
  // "password is abc123", "mera otp 123456", "pin: 4821", but not "password change kaise karun"
  [/\b(pass\s?word|passcode|pwd|otp|one[- ]time (?:code|password)|verification code|cvv|pin|token|secret|api key)\b(?:\s*(?:(?:is|hai|h|ye|yeh)\b|[:=-])\s*)+\S+/gi, '$1 [secret removed]'],
  [/\b(pass\s?word|passcode|pwd|otp|verification code|cvv|pin|token|api key)\s+(?=\S*\d)\S+/gi, '$1 [secret removed]'],
  // Cards, Aadhaar, phone numbers. Not every row of digits: "2 3 5 7 11 13" is a reasoning question.
  [/\b\d{4}([ -])\d{4}\1\d{4}(?:\1\d{1,7})?\b|(?:\+?91[ -]?)?\b\d{5}[ -]\d{5}\b|\+?\d{10,19}\b/g, '[number removed]'],
  [/https?:\/\/\S+/gi, '[link removed]'],
];

export function redact(text: string): string {
  let out = text.normalize('NFKC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ');
  for (const [re, by] of RULES) out = out.replace(re, by);
  return out.replace(/\s{2,}/g, ' ').trim();
}
