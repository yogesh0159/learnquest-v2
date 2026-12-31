const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

const isProd = process.env.NODE_ENV === "production";
// Texts that stand in this public repository. Anybody can read them, so anybody could sign a valid login with them.
const PUBLIC_SECRETS = new Set(["learnquest_dev_secret_change_me", "put-a-long-random-text-here", "<long-random-secret>", "test_secret", "changeme", "secret"]);

/** Checks the signing secret: production refuses to start without one or with one that everybody can read; a short one gives a warning. */
function checkSecret(secret, production = isProd) {
  if (!production) return { ok: true, secret: secret || "learnquest_dev_secret_change_me" };
  if (!secret) throw new Error("JWT_SECRET is required when NODE_ENV=production. Set it in your Railway service variables before deploying.");
  if (PUBLIC_SECRETS.has(secret.trim())) throw new Error("JWT_SECRET is an example text from the public repository. Set your own long random text in the Railway service variables.");
  return { ok: true, secret, weak: secret.length < 32 };
}
const checked = checkSecret(process.env.JWT_SECRET);
if (checked.weak) console.warn("SECURITY: JWT_SECRET is shorter than 32 characters. Use a longer random text (changing it signs everybody out once).");
const JWT_SECRET = checked.secret;

/** A code that stands for an email or a network address. Made with the secret of the server: without it nobody can find out whose code it is. */
const fingerprint = (value) => crypto.createHmac("sha256", JWT_SECRET).update(String(value)).digest("hex").slice(0, 40);

const PASSWORD_COST = 11;
const PIN_COST = 8;

// bcrypt hash prefixes ($2a$, $2b$, $2y$) — used to detect whether a stored
// PIN/password value is already hashed (for the legacy-PIN migration).
const BCRYPT_HASH_RE = /^\$2[aby]\$/;

function isBcryptHash(value) {
  return typeof value === "string" && BCRYPT_HASH_RE.test(value);
}

// Compared when an account does not exist, so that the answer takes equally long (made at start, with the current cost).
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(`no-account-${Math.random()}`, PASSWORD_COST);
const DUMMY_PIN_HASH = bcrypt.hashSync(`no-child-${Math.random()}`, PIN_COST);

async function hashPassword(password) {
  return bcrypt.hash(String(password), PASSWORD_COST);
}
async function verifyPassword(password, hash) {
  const ok = await bcrypt.compare(String(password), hash || DUMMY_PASSWORD_HASH);
  return Boolean(hash) && ok;
}
const needsRehash = (hash) => { try { return bcrypt.getRounds(hash) < PASSWORD_COST; } catch { return false; } };

async function hashPin(pin) {
  // A 4-digit PIN has low entropy regardless of cost factor, so a lighter cost keeps child login snappy.
  // What really protects a PIN is the lock after wrong tries (utils/login-guard.js).
  return bcrypt.hash(String(pin), PIN_COST);
}

async function verifyPin(pin, hashOrPlain) {
  if (isBcryptHash(hashOrPlain)) {
    return bcrypt.compare(String(pin), hashOrPlain);
  }
  // Legacy plaintext PIN (pre-upgrade record that hasn't been migrated yet).
  return String(pin) === String(hashOrPlain);
}

/** A login is valid for one day for a parent and for a week for a child. `tv` (token version) lets the server end every older login at once. */
function signToken({ id, role, parentId, tv = 0 }) {
  const claims = { id, role, tv: Number(tv || 0) };
  if (parentId) claims.parentId = parentId;
  return jwt.sign(claims, JWT_SECRET, { algorithm: "HS256", expiresIn: role === "parent" ? "1d" : "7d" });
}
function readToken(header) {
  const text = String(header || "");
  if (!text.startsWith("Bearer ") || text.length > 2000) return null;
  try { return jwt.verify(text.slice(7), JWT_SECRET, { algorithms: ["HS256"] }); } catch { return null; }
}

/** The token version now stored for an account; null when the account was deleted. */
async function lookupAccount(claims) {
  const db = require("../db");
  const table = claims.role === "parent" ? "parents" : claims.role === "child" ? "children" : null;
  if (!table) return null;
  const row = await db.one(`SELECT token_version FROM ${table} WHERE id = ?`, [String(claims.id || "")]);
  return row ? Number(row.token_version || 0) : null;
}

/**
 * Every protected route: a valid signature AND the right role AND an account that still exists AND a login that was not ended
 * (password or PIN changed, "sign out everywhere", profile deleted).
 */
function requireAuth(role, { lookup = lookupAccount } = {}) {
  return async (req, res, next) => {
    if (!req.headers.authorization) return res.status(401).json({ error: "Missing auth token" });
    const claims = readToken(req.headers.authorization);
    if (!claims) return res.status(401).json({ error: "Invalid or expired token" });
    if (role && claims.role !== role) return res.status(403).json({ error: `Requires ${role} role` });
    let version;
    try { version = await lookup(claims); } catch (err) { return next(err); }
    if (version === null || version !== Number(claims.tv || 0)) {
      return res.status(401).json({ error: "Your session has ended. Please sign in again.", code: version === null ? "ACCOUNT_GONE" : "SESSION_ENDED" });
    }
    req.user = claims;
    next();
  };
}

module.exports = { fingerprint, signToken, readToken, requireAuth, hashPin, verifyPin, isBcryptHash, hashPassword, verifyPassword, needsRehash, checkSecret, DUMMY_PIN_HASH };
