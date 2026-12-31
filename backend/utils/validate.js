// Small dependency-free validation helpers shared across routes.
// Keeps request-parsing rules consistent instead of re-implementing
// ad-hoc String()/Number() checks in every route file.

const PIN_RE = /^\d{4}$/;

function asString(value, { trim = true, maxLength = 500 } = {}) {
  let str = typeof value === "string" ? value : value == null ? "" : String(value);
  if (trim) str = str.trim();
  if (maxLength && str.length > maxLength) str = str.slice(0, maxLength);
  return str;
}

function isNonEmptyString(value, { minLength = 1, maxLength = 500 } = {}) {
  const str = asString(value, { maxLength: maxLength + 1 });
  return str.length >= minLength && str.length <= maxLength;
}

function isValidEmail(value) {
  // Checked in simple steps instead of one long pattern: takes the same short time for every input.
  const str = asString(value, { maxLength: 255 });
  const at = str.indexOf("@");
  if (at < 1 || at !== str.lastIndexOf("@") || /[\s<>,;:"()\\[\]]/.test(str)) return false;
  const parts = str.slice(at + 1).split(".");
  return parts.length >= 2 && parts.every((part) => part.length > 0);
}

function isValidPin(value) {
  return PIN_RE.test(asString(value, { trim: true, maxLength: 8 }));
}

// The passwords that are tried first by everybody who guesses.
const COMMON_PASSWORDS = new Set(["password", "password1", "password12", "password123", "passw0rd", "12345678", "123456789", "1234567890", "0123456789", "87654321", "11111111", "00000000", "88888888", "12341234", "11223344", "123123123", "qwertyui", "qwerty12", "qwerty123", "qwertyuiop", "1q2w3e4r", "1qaz2wsx", "abcd1234", "abc12345", "abcdefgh", "asdfghjk", "iloveyou", "sunshine", "princess", "football", "cricket1", "welcome1", "welcome123", "admin123", "admin1234", "letmein1", "india123", "india1234", "bharat123", "krishna1", "ganesh123", "learnquest", "learnquest1", "learnquest123"]);

/** null when a NEW password is good enough, otherwise what is wrong with it (existing accounts keep their password). */
function passwordProblem(value, { email = "", name = "" } = {}) {
  const str = typeof value === "string" ? value : "";
  if (str.length < 8) return "Please use a password of at least 8 characters";
  if (Buffer.byteLength(str, "utf8") > 72) return "Please use a shorter password";                                     // bcrypt reads only the first 72 bytes
  const low = str.toLowerCase();
  if (COMMON_PASSWORDS.has(low) || /^(.)\1+$/.test(str)) return "This password is too easy to guess. Please choose another one";
  const mail = String(email).toLowerCase().split("@")[0], who = String(name).toLowerCase().replace(/\s+/g, "");
  if (low === String(email).toLowerCase() || (mail.length >= 4 && low === mail) || (who.length >= 4 && low === who)) return "Please do not use your name or email as the password";
  return null;
}
const isValidPassword = (value, about) => passwordProblem(value, about) === null;

/** Names and other short texts: no control characters and no characters that could start HTML. */
function cleanText(value, options) {
  return asString(String(value ?? "").replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069<>]/g, " ").replace(/\s+/g, " "), options);
}

function clampInt(value, min, max, fallback = min) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function isOneOf(value, allowed) {
  return allowed.includes(value);
}

module.exports = {
  asString,
  isNonEmptyString,
  isValidEmail,
  isValidPin,
  isValidPassword,
  passwordProblem,
  cleanText,
  clampInt,
  isOneOf,
};
