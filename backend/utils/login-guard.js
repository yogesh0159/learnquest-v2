// Locks a login after wrong tries.  Kept in the database, so a restart or a new IP address does not help somebody who guesses.
//   child PIN (only 10,000 possibilities): counted for the child itself, whoever tries. A parent can set a new PIN, which also unlocks.
//   parent password: counted for "this e-mail from this address", and - much later - for the e-mail alone, so that a stranger
//   cannot easily lock somebody else out.
const crypto = require("crypto");
const db = require("../db");

const MINUTE = 60000, HOUR = 60 * MINUTE, FORGET = 7 * 24 * HOUR;
const RULES = {
  pin: (n) => (n < 5 ? 0 : n < 10 ? 5 * MINUTE : n < 20 ? HOUR : 24 * HOUR),
  parentAddress: (n) => (n < 8 ? 0 : n < 16 ? 10 * MINUTE : HOUR),
  parentAccount: (n) => (n < 60 ? 0 : 15 * MINUTE),
};
const keyFor = (kind, value) => `${kind}:${crypto.createHash("sha256").update(String(value)).digest("hex").slice(0, 40)}`;      // no e-mail or IP address is stored in readable form

/** @returns {Promise<number>} milliseconds until the next try is allowed (0 = allowed) */
async function lockedFor(keys, now = Date.now()) {
  let wait = 0;
  for (const key of keys) { const row = await db.one("SELECT locked_until_ms FROM login_guard WHERE id = ?", [key]); wait = Math.max(wait, Number(row?.locked_until_ms || 0) - now); }
  return Math.max(0, wait);
}
async function failed(kind, key, now = Date.now()) {
  const row = await db.one("SELECT failures, last_failed_ms FROM login_guard WHERE id = ?", [key]);
  if (!row) {
    try { await db.run("INSERT INTO login_guard (id, failures, last_failed_ms, locked_until_ms) VALUES (?, 1, ?, 0)", [key, now]); return 1; }
    catch { /* two wrong tries at the same moment: the row exists now */ }
  }
  if (row && now - Number(row.last_failed_ms) > FORGET) await db.run("UPDATE login_guard SET failures = 0 WHERE id = ?", [key]);
  await db.run("UPDATE login_guard SET failures = failures + 1, last_failed_ms = ? WHERE id = ?", [now, key]);        // adding in the database: parallel tries are all counted
  const count = Number((await db.one("SELECT failures FROM login_guard WHERE id = ?", [key]))?.failures || 1);
  const lock = RULES[kind](count);
  if (lock) await db.run("UPDATE login_guard SET locked_until_ms = ? WHERE id = ?", [now + lock, key]);
  return count;
}
async function clear(...keys) { for (const key of keys) await db.run("DELETE FROM login_guard WHERE id = ?", [key]); }
async function tidy(now = Date.now()) { await db.run("DELETE FROM login_guard WHERE last_failed_ms < ? AND locked_until_ms < ?", [now - FORGET, now]); }
function lockedAnswer(res, ms) {
  const minutes = Math.max(1, Math.ceil(ms / MINUTE));
  res.setHeader("Retry-After", String(Math.ceil(ms / 1000)));
  return res.status(429).json({ error: `Too many wrong tries. Please wait ${minutes < 90 ? `${minutes} minute${minutes === 1 ? "" : "s"}` : `${Math.ceil(minutes / 60)} hours`} and try again.`, code: "LOCKED", retryMinutes: minutes });
}
module.exports = { RULES, keyFor, lockedFor, failed, clear, tidy, lockedAnswer };
