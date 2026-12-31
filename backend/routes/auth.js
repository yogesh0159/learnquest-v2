const crypto = require("crypto");
const express = require("express");
const { nanoid } = require("nanoid");
const db = require("../db");
const { signToken, requireAuth, hashPin, verifyPin, hashPassword, verifyPassword, needsRehash, DUMMY_PIN_HASH } = require("../utils/auth");
const guard = require("../utils/login-guard");
const logger = require("../utils/logger");
const mail = require("../utils/mail");
const asyncRoute = require("../utils/async-route");
const { authLimiter, forgotLimiter, signupLimiter, pinLoginLimiter, writeLimiter, clientAddress } = require("../utils/rate-limit");
const { isNonEmptyString, isValidEmail, passwordProblem, isValidPin, isOneOf, asString, cleanText } = require("../utils/validate");

const router = express.Router();
const MAX_PROFILES = 12;
const POLICY_VERSION = "2026-12-31";                       // the date at the top of frontend/privacy.html
// The local testing page (explorer.html) makes accounts with a password that everybody can read. They must never work on a real server.
const isDemoEmail = (email) => /@learnquest\.local$/.test(email) && process.env.NODE_ENV === "production";

/** Age group of the older worlds (their question lists end at 12); Jungle Run uses the real age, 4 to 99. */
function ageGroupFor(age) {
  if (!Number.isInteger(age) || age < 4 || age > 99) return null;
  if (age <= 6) return "4-6";
  if (age <= 9) return "7-9";
  return "10-12";
}

router.post("/parent/signup", signupLimiter, asyncRoute(async (req, res) => {
  const name = cleanText(req.body?.name, { maxLength: 120 });
  const email = asString(req.body?.email, { maxLength: 255 }).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!isNonEmptyString(name, { maxLength: 120 }) || !isValidEmail(email) || isDemoEmail(email)) {
    return res.status(400).json({ error: "Please enter your name and a valid email" });
  }
  const problem = passwordProblem(password, { email, name });
  if (problem) return res.status(400).json({ error: problem, code: "WEAK_PASSWORD" });
  if (req.body?.consent !== true) return res.status(400).json({ error: "Please confirm that you are 18 or older and agree to the privacy policy", code: "CONSENT_NEEDED" });

  const existing = await db.one("SELECT id FROM parents WHERE email = ?", [email]);
  if (existing) return res.status(409).json({ error: "Email already registered" });

  const id = `parent_${nanoid(16)}`;
  const passwordHash = await hashPassword(password);
  try {
    await db.run(
      "INSERT INTO parents (id, name, email, password_hash, consent_at, consent_version) VALUES (?, ?, ?, ?, ?, ?)",
      [id, name, email, passwordHash, new Date().toISOString(), POLICY_VERSION]
    );
  } catch (err) {
    if (await db.one("SELECT id FROM parents WHERE email = ?", [email])) return res.status(409).json({ error: "Email already registered" });       // pressed twice
    throw err;
  }

  const token = signToken({ id, role: "parent", tv: 0 });
  res.status(201).json({ token, parent: { id, name, email } });
}));

router.post("/parent/login", authLimiter, asyncRoute(async (req, res) => {
  const email = asString(req.body?.email, { maxLength: 255 }).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password.slice(0, 200) : "";
  const hereKey = guard.keyFor("pa", `${email}|${clientAddress(req)}`), accountKey = guard.keyFor("pe", email);
  const wait = await guard.lockedFor([hereKey, accountKey]);
  if (wait) return guard.lockedAnswer(res, wait);

  const parent = email && !isDemoEmail(email) ? await db.one("SELECT * FROM parents WHERE email = ?", [email]) : null;
  // The password is always checked, also when nobody has this email: the answer takes equally long and does not tell who is registered.
  if (!(await verifyPassword(password, parent?.password_hash)) || !parent) {
    await guard.failed("parentAddress", hereKey); if (parent) await guard.failed("parentAccount", accountKey);
    logger.warn({ event: "parent_login_failed" }, "security");
    return res.status(401).json({ error: "Invalid email or password" });
  }
  await guard.clear(hereKey, accountKey);
  if (needsRehash(parent.password_hash)) await db.run("UPDATE parents SET password_hash = ? WHERE id = ?", [await hashPassword(password), parent.id]);

  const token = signToken({ id: parent.id, role: "parent", tv: parent.token_version });
  res.json({ token, parent: { id: parent.id, name: parent.name, email: parent.email } });
}));

// ---------------------------------------------------------------------------
// Forgot password.  The link works once, for 30 minutes; only a hash of its code is stored.
// ---------------------------------------------------------------------------
const RESET_MS = 30 * 60 * 1000;
const hashCode = (code) => crypto.createHash("sha256").update(code).digest("hex");       // the code has 256 random bits, so a fast hash is enough

/** What the login page may offer (the form appears only when the server can send emails). */
router.get("/options", (req, res) => res.json({ passwordReset: mail.mailReady() }));

async function sendResetLink(email, lang) {
  const parent = await db.one("SELECT id, name, email FROM parents WHERE email = ?", [email]);
  if (!parent) return;
  const now = Date.now();
  await db.run("DELETE FROM password_resets WHERE created_ms < ?", [now - 24 * 3600 * 1000]);
  const recent = await db.one("SELECT COUNT(*) AS n FROM password_resets WHERE parent_id = ? AND created_ms > ?", [parent.id, now - 3600 * 1000]);
  if (Number(recent?.n || 0) >= 3) return;                                              // nobody can fill somebody's mailbox
  const code = crypto.randomBytes(32).toString("base64url");
  await db.run("INSERT INTO password_resets (id, parent_id, created_ms, expires_ms) VALUES (?, ?, ?, ?)", [hashCode(code), parent.id, now, now + RESET_MS]);
  await mail.send(parent.email, "reset", lang, parent.name, `/reset-password.html#token=${code}`);
}
router.post("/parent/forgot", forgotLimiter, asyncRoute(async (req, res) => {
  if (!mail.mailReady()) return res.status(503).json({ error: "Please write to us from your registered email address", code: "MAIL_OFF" });
  const email = asString(req.body?.email, { maxLength: 255 }).toLowerCase();
  if (!isValidEmail(email)) return res.status(400).json({ error: "Please enter a valid email" });
  // The answer comes first and is always the same: neither its text nor its time tells whether somebody has an account here.
  res.json({ ok: true });
  sendResetLink(email, isOneOf(req.body?.language, ["en", "hi", "mr"]) ? req.body.language : "en").catch((err) => logger.error({ event: "reset_failed", err: err.message }, "security"));
}));
router.post("/parent/reset", authLimiter, asyncRoute(async (req, res) => {
  const code = typeof req.body?.token === "string" && /^[A-Za-z0-9_-]{43}$/.test(req.body.token) ? req.body.token : "";
  const bad = () => res.status(400).json({ error: "This link is no longer valid. Please ask for a new one.", code: "BAD_LINK" });
  if (!code) return bad();
  const id = hashCode(code); const row = await db.one("SELECT parent_id, expires_ms FROM password_resets WHERE id = ?", [id]);
  const parent = row && Number(row.expires_ms) > Date.now() ? await db.one("SELECT id, name, email FROM parents WHERE id = ?", [row.parent_id]) : null;
  if (!parent) return bad();
  const problem = passwordProblem(req.body?.newPassword, parent);
  if (problem) return res.status(400).json({ error: problem, code: "WEAK_PASSWORD" });       // the link stays valid for another try
  const hash = await hashPassword(req.body.newPassword);
  const done = await db.transaction(async (tx) => {
    const used = await tx.run("DELETE FROM password_resets WHERE id = ?", [id]);           // of two requests at the same moment only one gets a row
    if (!used.changes) return false;
    await tx.run("DELETE FROM password_resets WHERE parent_id = ?", [parent.id]);
    await tx.run("UPDATE parents SET password_hash = ?, token_version = token_version + 1 WHERE id = ?", [hash, parent.id]);
    return true;
  });
  if (!done) return bad();
  await guard.clear(guard.keyFor("pa", `${parent.email}|${clientAddress(req)}`), guard.keyFor("pe", parent.email), guard.keyFor("re", parent.id));
  logger.info({ event: "parent_password_reset" }, "security");
  res.json({ ok: true });
  mail.send(parent.email, "changed", isOneOf(req.body?.language, ["en", "hi", "mr"]) ? req.body.language : "en", parent.name, "/parent.html");
}));

/** "Sign out on every device": every login of the parent and of all profiles stops working at once. */
router.post("/parent/logout-all", requireAuth("parent"), asyncRoute(async (req, res) => {
  await db.transaction(async (tx) => {
    await tx.run("UPDATE parents SET token_version = token_version + 1 WHERE id = ?", [req.user.id]);
    await tx.run("UPDATE children SET token_version = token_version + 1 WHERE parent_id = ?", [req.user.id]);
  });
  res.json({ ok: true });
}));

router.post("/child/create", requireAuth("parent"), writeLimiter, asyncRoute(async (req, res) => {
  const name = cleanText(req.body?.name, { maxLength: 120 });
  const age = Number(req.body?.age);
  const language = isOneOf(req.body?.language, ["en", "hi", "mr"]) ? req.body.language : "en";
  const avatar = cleanText(req.body?.avatar || "🦊", { maxLength: 32 });
  const pin = asString(req.body?.pin, { maxLength: 8 });
  const className = cleanText(req.body?.className, { maxLength: 80 });
  const ageGroup = ageGroupFor(age);

  if (!isNonEmptyString(name, { maxLength: 120 }) || !ageGroup || !isValidPin(pin)) {
    return res.status(400).json({ error: "Valid name, age (4-99), and a 4-digit PIN are required" });
  }

  // A valid JWT can become stale if a database is reset/replaced while the
  // browser still has the old session. Check the parent before inserting so
  // the foreign-key constraint never turns this into a generic 500 error.
  const parent = await db.one("SELECT id FROM parents WHERE id = ?", [req.user.id]);
  if (!parent) {
    return res.status(401).json({
      error: "Your parent session is no longer valid. Please sign in again.",
      code: "STALE_PARENT_SESSION",
    });
  }
  const profiles = await db.one("SELECT COUNT(*) AS n FROM children WHERE parent_id = ?", [req.user.id]);
  if (Number(profiles?.n || 0) >= MAX_PROFILES) return res.status(409).json({ error: `One family can have up to ${MAX_PROFILES} profiles`, code: "TOO_MANY_PROFILES" });

  const id = `child_${nanoid(10)}`;
  const pinHash = await hashPin(pin);
  await db.transaction(async (tx) => {
    await tx.run(`
      INSERT INTO children (id, parent_id, name, age, age_group, class, language, avatar, pin)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [id, req.user.id, name, age, ageGroup, className || null, language, avatar, pinHash]);

    const level1 = await tx.one("SELECT id FROM game_levels WHERE world_id = ? AND level_number = 1", ["jungle"]);
    if (level1) {
      await tx.run(
        "INSERT INTO child_level_progress (id, child_id, level_id, status) VALUES (?, ?, ?, ?)",
        [`clp_${nanoid(10)}`, id, level1.id, "unlocked"]
      );
    }

    const starterReward = await tx.one("SELECT id FROM rewards WHERE id = ?", ["reward_forest_fox"]);
    if (starterReward) {
      await tx.run(
        "INSERT INTO child_rewards (id, child_id, reward_id) VALUES (?, ?, ?)",
        [`cr_${nanoid(10)}`, id, starterReward.id]
      );
      await tx.run(
        "INSERT INTO child_equipped_rewards (id, child_id, slot, reward_id) VALUES (?, ?, ?, ?)",
        [`cer_${nanoid(10)}`, id, "character", starterReward.id]
      );
    }
  });

  res.status(201).json({ child: { id, name, age, age_group: ageGroup, language, avatar } });
}));

router.get("/child/list", requireAuth("parent"), asyncRoute(async (req, res) => {
  const children = await db.all(
    "SELECT id, name, age, age_group, language, avatar, xp, coins, overall_level, streak_count FROM children WHERE parent_id = ? ORDER BY created_at ASC",
    [req.user.id]
  );
  res.json({ children });
}));

router.post("/child/login", pinLoginLimiter, asyncRoute(async (req, res) => {
  const childId = asString(req.body?.childId, { maxLength: 64 });
  const pin = asString(req.body?.pin, { maxLength: 8 });
  const child = childId ? await db.one("SELECT * FROM children WHERE id = ?", [childId]) : null;
  const key = guard.keyFor("pin", childId);
  if (child) { const wait = await guard.lockedFor([key]); if (wait) return guard.lockedAnswer(res, wait); }

  // Compared also when the child doesn't exist, so that the time of the answer doesn't tell whether an ID is valid.
  const pinOk = await verifyPin(pin, child ? child.pin : DUMMY_PIN_HASH);
  if (!child || !pinOk) {
    if (child) { const n = await guard.failed("pin", key); if (n >= 5) logger.warn({ event: "child_pin_locked", failures: n }, "security"); }
    return res.status(401).json({ error: "Invalid child ID or PIN" });
  }
  await guard.clear(key);

  // Transparently upgrade a legacy plaintext PIN to a bcrypt hash the first
  // time this child logs in successfully after the security upgrade.
  if (!child.pin.startsWith("$2")) {
    const upgradedHash = await hashPin(pin);
    await db.run("UPDATE children SET pin = ? WHERE id = ?", [upgradedHash, child.id]);
  }

  const token = signToken({ id: child.id, role: "child", parentId: child.parent_id, tv: child.token_version });
  res.json({
    token,
    child: {
      id: child.id,
      name: child.name,
      age: child.age,
      age_group: child.age_group,
      language: child.language,
      avatar: child.avatar,
      xp: Number(child.xp || 0),
      coins: Number(child.coins || 0),
      overall_level: Number(child.overall_level || 1),
      streak_count: Number(child.streak_count || 0),
    },
  });
}));

module.exports = router;
module.exports.ageGroupFor = ageGroupFor;
module.exports.POLICY_VERSION = POLICY_VERSION;
