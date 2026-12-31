const test = require("node:test");
const assert = require("node:assert/strict");

// utils/auth.js throws at require-time if NODE_ENV=production without
// JWT_SECRET, so make sure the test env looks like local dev.
delete process.env.NODE_ENV;
process.env.JWT_SECRET = process.env.JWT_SECRET || "test_secret";

const { hashPin, verifyPin, isBcryptHash, signToken, requireAuth } = require("../utils/auth");

test("hashPin produces a bcrypt hash, not the raw PIN", async () => {
  const hash = await hashPin("1234");
  assert.notEqual(hash, "1234");
  assert.equal(isBcryptHash(hash), true);
});

test("verifyPin matches the correct PIN against its hash", async () => {
  const hash = await hashPin("4321");
  assert.equal(await verifyPin("4321", hash), true);
  assert.equal(await verifyPin("0000", hash), false);
});

test("verifyPin still accepts legacy plaintext PINs (pre-migration)", async () => {
  assert.equal(await verifyPin("1234", "1234"), true);
  assert.equal(await verifyPin("9999", "1234"), false);
});

test("signToken + requireAuth round-trip via a fake request", async () => {
  const token = signToken({ id: "child_1", role: "child", name: "Test" });
  const middleware = requireAuth("child", { lookup: async () => 0 });
  const req = { headers: { authorization: `Bearer ${token}` } };
  let nextCalled = false;
  const res = { status: () => res, json: () => res };
  await middleware(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(req.user.id, "child_1");
});

test("requireAuth rejects a missing token", async () => {
  const middleware = requireAuth("child");
  const req = { headers: {} };
  let statusCode = null;
  const res = {
    status(code) { statusCode = code; return this; },
    json() { return this; },
  };
  await middleware(req, res, () => { throw new Error("next() should not be called"); });
  assert.equal(statusCode, 401);
});

const run = async (token, options, role = "child") => { let status = 200, body = null, next = false; const res = { status(c) { status = c; return this; }, json(b) { body = b; return this; } }; await requireAuth(role, options)({ headers: { authorization: `Bearer ${token}` } }, res, () => { next = true; }); return { status, body, next }; };

test("a login stops working when it was ended, when the account is gone, and for the wrong role", async () => {
  const token = signToken({ id: "child_1", role: "child", tv: 3 });
  assert.equal((await run(token, { lookup: async () => 3 })).next, true);
  assert.equal((await run(token, { lookup: async () => 4 })).body.code, "SESSION_ENDED");
  assert.equal((await run(token, { lookup: async () => null })).body.code, "ACCOUNT_GONE");
  assert.equal((await run(token, { lookup: async () => 3 }, "parent")).status, 403);
});

test("forged logins are refused: other secret, no signature (alg none), changed content", async () => {
  const jwt = require("jsonwebtoken"); const ok = { lookup: async () => 0 };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  assert.equal((await run(jwt.sign({ id: "child_1", role: "child", tv: 0 }, "learnquest_dev_secret_change_me_x"), ok)).status, 401);
  assert.equal((await run(`${b64({ alg: "none", typ: "JWT" })}.${b64({ id: "child_1", role: "child", tv: 0 })}.`, ok)).status, 401);
  const [h, , sig] = signToken({ id: "child_1", role: "child" }).split(".");
  assert.equal((await run(`${h}.${b64({ id: "parent_1", role: "parent", tv: 0, exp: 9999999999 })}.${sig}`, ok, "parent")).status, 401);
});

test("production needs a private signing secret; the example texts of the public repository are refused", () => {
  const { checkSecret } = require("../utils/auth");
  for (const bad of ["", undefined, "learnquest_dev_secret_change_me", "put-a-long-random-text-here"]) assert.throws(() => checkSecret(bad, true), /JWT_SECRET/);
  assert.equal(checkSecret("short-but-private", true).weak, true); assert.equal(checkSecret("x".repeat(40), true).weak, false);
});
