const rateLimit = require("express-rate-limit");
const { readToken } = require("./auth");

/** One household has a whole block of IPv6 addresses: count the /64 block, not the single address. */
function clientAddress(req) {
  const ip = String(req.ip || "unknown").replace(/^::ffff:/, "");
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.split("::"); const h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
  return full.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
// Mobile networks put thousands of people behind one address. A signed-in player is therefore counted alone (only when the login is genuine).
function clientKey(req) {
  const claims = readToken(req.headers.authorization);
  return claims?.id ? `user:${claims.id}` : `ip:${clientAddress(req)}`;
}
const limiter = (options) => rateLimit({ standardHeaders: true, legacyHeaders: false, keyGenerator: clientKey, message: { error: "Too many requests. Please slow down and try again shortly.", code: "SLOW_DOWN" }, ...options });
const byAddress = (req) => clientAddress(req);

const apiLimiter = limiter({ windowMs: 60 * 1000, limit: 300 });                                                    // everything
const authLimiter = limiter({ windowMs: 15 * 60 * 1000, limit: 30, keyGenerator: byAddress, skipSuccessfulRequests: true, message: { error: "Too many attempts. Please wait a few minutes and try again.", code: "SLOW_DOWN" } });      // wrong tries only
const signupLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 40, keyGenerator: byAddress, message: { error: "Too many new accounts from this network. Please try again in an hour.", code: "SLOW_DOWN" } });
const forgotLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 15, keyGenerator: byAddress });                          // every call may send an email
const pinLoginLimiter = limiter({ windowMs: 15 * 60 * 1000, limit: 40, keyGenerator: byAddress, skipSuccessfulRequests: true, message: { error: "Too many PIN attempts. Please wait a few minutes and try again.", code: "SLOW_DOWN" } });
const writeLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 240 });                                               // saving runs, tasks and profiles

module.exports = { apiLimiter, authLimiter, forgotLimiter, signupLimiter, pinLoginLimiter, writeLimiter, clientAddress, clientKey };
