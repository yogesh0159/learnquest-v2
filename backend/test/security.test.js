// Attacks against the REAL server on a temporary database: guessing, forged and ended logins, other families' data, damaged input, headers.
// With LQ_TEST_MYSQL_URL the same attacks run against MySQL / MariaDB.
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const serverJs = path.join(__dirname, "..", "server.js");
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function start(extra = {}, dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lq-sec-")), "t.sqlite")) {
  const port = await freePort(); const env = { ...process.env, PORT: String(port), HOST: "127.0.0.1", NODE_ENV: "production", JWT_SECRET: "k".repeat(48), SQLITE_PATH: dbFile, LOG_LEVEL: "info", ...extra };
  for (const k of ["MYSQL_URL", "DATABASE_URL", "MYSQLHOST"]) if (!(k in extra)) delete env[k];
  if (process.env.LQ_TEST_MYSQL_URL) env.MYSQL_URL = process.env.LQ_TEST_MYSQL_URL;
  const proc = spawn(process.execPath, [serverJs], { env, stdio: ["ignore", "pipe", "pipe"] }); let log = ""; proc.stdout.on("data", (d) => (log += d)); proc.stderr.on("data", (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { if (proc.exitCode !== null) return { proc, log: () => log, dead: true }; try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* starting */ } await sleep(200); }
  let n = 0; const call = async (method, url, body, token, headers = {}) => { const r = await fetch(base + url, { method, headers: { "Content-Type": "application/json", "X-Forwarded-For": `10.0.${n >> 8}.${n++ & 255}`, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) }); return { status: r.status, headers: r.headers, json: await r.json().catch(() => ({})) }; };      // every call comes from another address, like a real attacker's
  const tag = crypto.randomBytes(4).toString("hex"); const family = async (who) => { const email = `${who}-${tag}@example.com`; const token = (await call("POST", "/api/auth/parent/signup", { name: who, email, password: "mango-tree-77", consent: true })).json.token; const kid = (await call("POST", "/api/auth/child/create", { name: `Kid ${who}`, age: 9, pin: "4821" }, token)).json.child; const kidToken = (await call("POST", "/api/auth/child/login", { childId: kid.id, pin: "4821" })).json.token; return { email, token, kid, kidToken }; };
  return { proc, base, call, family, log: () => log, dbFile };
}

test("sign-up: consent, strong password, clean names; ages 4 to 99; no demo family on a real server; at most 12 profiles", async () => {
  const s = await start(); try {
    const up = (over) => s.call("POST", "/api/auth/parent/signup", { name: "Asha", email: `x${crypto.randomBytes(4).toString("hex")}@example.com`, password: "mango-tree-77", consent: true, ...over });
    assert.equal((await up({ consent: false })).json.code, "CONSENT_NEEDED"); assert.equal((await up({ consent: "true" })).status, 400);
    for (const password of ["short1", "password123", "aaaaaaaaaaaa", "x".repeat(80), { length: 20 }, ["mango-tree-77"], null]) assert.equal((await up({ password })).status, 400, JSON.stringify(password));
    assert.equal((await up({ email: "demo.parent@learnquest.local" })).status, 400);
    const p = await up({ name: "<img src=x onerror=alert(1)>Asha" }); assert.equal(p.status, 201); assert.ok(!/[<>]/.test(p.json.parent.name));
    const kid = (age) => s.call("POST", "/api/auth/child/create", { name: "K", age, pin: "1234" }, p.json.token);
    for (const age of [4, 13, 17, 45, 99]) assert.equal((await kid(age)).status, 201, String(age)); for (const age of [3, 100, 7.5, "abc", null]) assert.equal((await kid(age)).status, 400, String(age));
    const old = (await s.call("GET", "/api/auth/child/list", undefined, p.json.token)).json.children.find((c) => c.age === 45); const t45 = (await s.call("POST", "/api/auth/child/login", { childId: old.id, pin: "1234" })).json.token;
    assert.equal((await s.call("GET", "/api/child/me", undefined, t45)).json.child.age, 45); assert.equal((await s.call("GET", "/api/questions?subject=maths", undefined, t45)).status, 200, "the older worlds work for grown-ups too");
    for (let i = 0; i < 7; i++) await kid(8); assert.equal((await kid(8)).json.code, "TOO_MANY_PROFILES");
  } finally { s.proc.kill(); } });

test("guessing a PIN: locked after 5 wrong tries even from many addresses, the right PIN does not help; the parent sets a new PIN", async () => {
  const s = await start(); try {
    const f = await s.family("pin"); const login = (pin) => s.call("POST", "/api/auth/child/login", { childId: f.kid.id, pin });
    for (let i = 0; i < 5; i++) assert.equal((await login(`000${i}`)).status, 401); const r = await login("4821"); assert.equal(r.status, 429); assert.equal(r.json.code, "LOCKED"); assert.ok(Number(r.headers.get("retry-after")) > 200);
    assert.equal((await s.call("POST", `/api/parent/child/${f.kid.id}/pin`, { pin: "12" }, f.token)).status, 400); assert.equal((await s.call("POST", `/api/parent/child/${f.kid.id}/pin`, { pin: "7391" }, f.token)).status, 200);
    assert.equal((await login("7391")).status, 200); assert.equal((await login("4821")).status, 401); assert.equal((await s.call("GET", "/api/child/me", undefined, f.kidToken)).status, 401, "older logins of the child end");
    await Promise.all(Array.from({ length: 30 }, (_, i) => login(String(1000 + i)))); assert.equal((await login("7391")).status, 429, "30 tries at the same moment are all counted");
  } finally { s.proc.kill(); } });

test("guessing a password: locked for the attacker's address; the family itself can still sign in", async () => {
  const s = await start(); try {
    const f = await s.family("pw"); const bad = { "X-Forwarded-For": "203.0.113.9" }; const login = (password, h) => s.call("POST", "/api/auth/parent/login", { email: f.email, password }, undefined, h);
    for (let i = 0; i < 8; i++) assert.equal((await login(`wrong-guess-${i}`, bad)).status, 401); assert.equal((await login("mango-tree-77", bad)).status, 429); assert.equal((await login("mango-tree-77")).status, 200);
    const a = await s.call("POST", "/api/auth/parent/login", { email: "nobody@example.com", password: "whatever-1" }), b = await login("wrong"); assert.deepEqual([a.status, a.json], [b.status, b.json], "the answer does not tell whether an email is registered");
  } finally { s.proc.kill(); } });

test("forgot password: same answer for everybody, link works once, ends old logins, no code in the database or log, nobody can flood a mailbox", async () => {
  const http = require("node:http"); const mails = []; const box = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { mails.push({ key: q.headers.authorization, ...JSON.parse(b) }); r.end("{}"); }); }).listen(0, "127.0.0.1"); await new Promise((r) => box.once("listening", r));
  const off = await start(); try { assert.equal((await off.call("GET", "/api/auth/options")).json.passwordReset, false); assert.equal((await off.call("POST", "/api/auth/parent/forgot", { email: "a@example.com" })).json.code, "MAIL_OFF"); } finally { off.proc.kill(); }
  const s = await start({ RESEND_API_KEY: "re_test_key_1", MAIL_FROM: "LearnQuest <no-reply@example.com>", RAILWAY_PUBLIC_DOMAIN: "learnquest.example", RESEND_API_URL: `http://127.0.0.1:${box.address().port}/emails` }); try {
    const f = await s.family("forgot"); assert.equal((await s.call("GET", "/api/auth/options")).json.passwordReset, true); const arrived = async (n) => { for (let i = 0; i < 40 && mails.length < n; i++) await sleep(100); return mails.length; };
    const a = await s.call("POST", "/api/auth/parent/forgot", { email: "nobody@example.com" }), b = await s.call("POST", "/api/auth/parent/forgot", { email: f.email, language: "hi" }, undefined, { Host: "evil.example", "X-Forwarded-Host": "evil.example" }); assert.deepEqual([a.status, a.json], [b.status, b.json]);
    assert.equal(await arrived(1), 1); const m = mails[0]; assert.deepEqual(m.to, [f.email]); assert.equal(m.key, "Bearer re_test_key_1"); assert.ok(m.text.includes("https://learnquest.example/reset-password.html#token=") && !m.text.includes("evil")); assert.match(m.text, /30 मिनट/); const token = m.text.match(/token=([\w-]{43})/)[1];
    const reset = (t, p) => s.call("POST", "/api/auth/parent/reset", { token: t, newPassword: p }); for (const bad of ["", "x".repeat(43), null, { a: 1 }, ["b"], token + "x"]) assert.equal((await reset(bad, "blue-mountain-9")).json.code, "BAD_LINK");
    assert.equal((await reset(token, "12345678")).json.code, "WEAK_PASSWORD"); const two = await Promise.all([reset(token, "blue-mountain-9"), reset(token, "blue-mountain-8")]); assert.deepEqual(two.map((r) => r.status).sort(), [200, 400], "of two at the same moment one wins"); assert.equal((await reset(token, "blue-mountain-7")).json.code, "BAD_LINK");
    assert.equal((await s.call("GET", "/api/auth/child/list", undefined, f.token)).status, 401, "a thief is signed out"); assert.equal((await s.call("POST", "/api/auth/parent/login", { email: f.email, password: "mango-tree-77" })).status, 401); assert.equal((await s.call("POST", "/api/auth/parent/login", { email: f.email, password: two[0].status === 200 ? "blue-mountain-9" : "blue-mountain-8" })).status, 200);
    assert.equal(await arrived(2), 2); assert.match(mails[1].subject, /was changed/); for (let i = 0; i < 6; i++) await s.call("POST", "/api/auth/parent/forgot", { email: f.email }); await sleep(600); assert.equal(mails.length, 5, "at most three links an hour");
    const log = s.log(); for (const secret of [token, f.email, "re_test_key_1"]) assert.ok(!log.includes(secret), "in the log: " + secret);
    if (!process.env.LQ_TEST_MYSQL_URL) { const d = new DatabaseSync(s.dbFile); const rows = d.prepare("SELECT id FROM password_resets").all(); assert.equal(rows.length, 3); for (const x of mails.slice(2)) assert.ok(!rows.some((r) => x.text.includes(r.id))); d.exec("UPDATE password_resets SET expires_ms = 1"); d.close(); assert.equal((await reset(mails[4].text.match(/token=([\w-]{43})/)[1], "blue-mountain-5")).json.code, "BAD_LINK", "too late"); }
  } finally { s.proc.kill(); box.close(); } });

test("a family sees and changes only its own data; a child cannot act as a parent", async () => {
  const s = await start(); try {
    const A = await s.family("a"), B = await s.family("b"); const task = (await s.call("POST", "/api/parent/tasks", { childId: A.kid.id, title: "Tidy up", rewardValue: 5 }, A.token)).json.taskId;
    for (const [m, u, b] of [["GET", `/api/parent/dashboard/${A.kid.id}`], ["GET", `/api/parent/tasks/${A.kid.id}`], ["POST", "/api/parent/tasks", { childId: A.kid.id, title: "x" }], ["POST", `/api/parent/tasks/${task}/review`, { decision: "approve" }], ["DELETE", `/api/parent/child/${A.kid.id}`], ["POST", `/api/parent/child/${A.kid.id}/pin`, { pin: "1111" }]]) {
      assert.ok([403, 404].includes((await s.call(m, u, b, B.token)).status), `${m} ${u} as another parent`); assert.equal((await s.call(m, u, b, A.kidToken)).status, 403, `${m} ${u} as the child`); assert.equal((await s.call(m, u, b)).status, 401, `${m} ${u} without login`); }
    assert.equal((await s.call("POST", `/api/tasks/${task}/complete`, {}, B.kidToken)).status, 404); const list = JSON.stringify((await s.call("GET", "/api/auth/child/list", undefined, B.token)).json); assert.ok(!list.includes(A.kid.id));
    const mine = (await s.call("GET", "/api/parent/export", undefined, A.token)).json; const text = JSON.stringify(mine); assert.ok(text.includes(A.kid.id) && text.includes("Tidy up") && !text.includes(B.kid.id)); assert.ok(!/\$2[aby]\$|password|"pin"/.test(text), "no hashes in the download");
    await s.call("POST", `/api/tasks/${task}/complete`, {}, A.kidToken); const pay = await Promise.all(Array.from({ length: 5 }, () => s.call("POST", `/api/parent/tasks/${task}/review`, { decision: "approve" }, A.token))); assert.ok(pay.some((r) => r.json.rewardReleased));
    assert.equal((await s.call("GET", "/api/child/me", undefined, A.kidToken)).json.child.coins, 5, "five approvals at the same moment pay once");
  } finally { s.proc.kill(); } });

test("logins end: password change, sign out everywhere, deleted profile and account", async () => {
  const s = await start(); try {
    const f = await s.family("end"); const alive = async (t, u) => (await s.call("GET", u, undefined, t)).status; const P = "/api/auth/child/list", C = "/api/child/me";
    assert.equal((await s.call("POST", "/api/parent/password", { currentPassword: "nope", newPassword: "green-river-42" }, f.token)).json.code, "WRONG_PASSWORD"); assert.equal((await s.call("POST", "/api/parent/password", { currentPassword: "mango-tree-77", newPassword: "12345678" }, f.token)).json.code, "WEAK_PASSWORD");
    const n = await s.call("POST", "/api/parent/password", { currentPassword: "mango-tree-77", newPassword: "green-river-42" }, f.token); assert.equal(n.status, 200); assert.equal(await alive(f.token, P), 401); assert.equal(await alive(n.json.token, P), 200); assert.equal(await alive(f.kidToken, C), 200);
    assert.equal((await s.call("POST", "/api/auth/parent/logout-all", {}, n.json.token)).status, 200); assert.equal(await alive(n.json.token, P), 401); assert.equal(await alive(f.kidToken, C), 401);
    const p2 = (await s.call("POST", "/api/auth/parent/login", { email: f.email, password: "green-river-42" })).json.token; const c2 = (await s.call("POST", "/api/auth/child/login", { childId: f.kid.id, pin: "4821" })).json.token;
    assert.equal((await s.call("DELETE", `/api/parent/child/${f.kid.id}`, undefined, p2)).status, 200); assert.equal(await alive(c2, C), 401);
    for (let i = 0; i < 8; i++) assert.equal((await s.call("DELETE", "/api/parent/account", { password: `guess ${i}` }, p2)).status, 403); assert.equal((await s.call("DELETE", "/api/parent/account", { password: "green-river-42" }, p2)).status, 429, "a phone left open: the password cannot be guessed there either");
  } finally { s.proc.kill(); } });

test("damaged and hostile input never becomes a server error, and nothing private is in the log", async () => {
  const s = await start(); try {
    const f = await s.family("in"); const nasty = ["' OR 1=1 --", "\"; DROP TABLE parents; --", "%00", "../../etc/passwd", { $ne: null }, ["a", "b"], 1e308, -1, null, true, "\u0000", "x".repeat(5000)];
    for (const v of nasty) for (const [m, u, b, t] of [["POST", "/api/auth/parent/login", { email: v, password: v }], ["POST", "/api/auth/parent/signup", { name: v, email: v, password: v, consent: true }], ["POST", "/api/auth/child/login", { childId: v, pin: v }], ["POST", "/api/auth/child/create", { name: v, age: v, pin: v, avatar: v, className: v }, f.token], ["PUT", "/api/child/me", { avatar: v, language: v }, f.kidToken], ["POST", "/api/game/jungle-run", { runId: v, tally: v, distance: v }, f.kidToken], ["POST", "/api/game/runner/start", { levelId: v }, f.kidToken], ["POST", "/api/game/gate/attempt", { levelId: v, answers: v }, f.kidToken], ["POST", "/api/parent/tasks", { childId: f.kid.id, title: v, description: v, rewardValue: v }, f.token], ["POST", "/api/engine/verify", { seed: v, subject: v }], ["POST", "/api/parent/password", { currentPassword: v, newPassword: v }, f.token]]) { const r = await s.call(m, u, b, t); assert.ok(r.status < 500, `${m} ${u} ${JSON.stringify(v)?.slice(0, 40)} -> ${r.status}`); }
    for (const u of ["/api/questions?subject[]=a&subject=b&count=x", "/api/parent/dashboard/%27%20OR%201=1", "/%c0%ae%c0%ae/backend/server.js", "/..%2f..%2fpackage.json", "/%E0%A4%A"]) { const r = await fetch(s.base + u, { headers: { Authorization: `Bearer ${f.kidToken}` } }); assert.ok(r.status >= 400 && r.status < 500, `${u} -> ${r.status}`); }
    assert.equal((await s.call("POST", "/api/auth/parent/login", "{broken")).status, 400); assert.equal((await s.call("POST", "/api/auth/parent/login", JSON.stringify({ email: "x".repeat(90000) }))).status, 413);
    const proto = await s.call("POST", "/api/auth/child/create", '{"__proto__":{"role":"parent"},"name":"K","age":8,"pin":"1234"}', f.kidToken); assert.equal(proto.status, 403);
    assert.equal((await s.call("GET", "/api/auth/child/list", undefined, f.token)).status, 200, "the tables are still there");
    const log = s.log(); assert.ok(!/pin["'\s:=]{1,5}4821/i.test(log), "the PIN is in the log");        // the digits alone also occur by chance in request numbers
    for (const secret of ["mango-tree-77", f.email, f.token, f.kidToken]) assert.ok(!log.includes(secret), "in the log: " + secret);
  } finally { s.proc.kill(); } });

test("headers and files: strict script rules, HTTPS only, no developer pages, no private files, foreign websites are refused", async () => {
  const s = await start({ ALLOWED_ORIGINS: "https://good.example" }); try {
    const page = await fetch(s.base + "/parent.html"); const csp = page.headers.get("content-security-policy"); const script = csp.match(/script-src ([^;]+)/)[1]; assert.ok(!/unsafe-inline|https?:/.test(script), script); assert.match(csp, /script-src-attr 'none'/); assert.match(csp, /frame-ancestors 'none'/); assert.match(csp, /object-src 'none'/);
    const html = await page.text(); let checked = 0; for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/\bsrc=/.test(m[1])) { checked++; assert.ok(script.includes(crypto.createHash("sha256").update(m[2]).digest("base64")), "the page's own script is allowed"); } assert.ok(checked >= 2);
    assert.match(page.headers.get("strict-transport-security"), /max-age=31536000/); assert.equal(page.headers.get("x-content-type-options"), "nosniff"); assert.equal(page.headers.get("x-powered-by"), null); assert.equal((await fetch(s.base + "/api/health")).headers.get("cache-control"), "no-store");
    for (const u of ["/explorer.html", "/EXPLORER.html", "/explorer%2Ehtml", "//explorer.html", "/selftest.html", "/js/explorer.js", "/docs/EXPLORER_GUIDE.md", "/api/explorer/anything", "/backend/server.js", "/.env", "/package.json", "/source-assets/x.glb"]) assert.ok([400, 404].includes((await fetch(s.base + u)).status), u);
    assert.equal((await fetch(s.base + "/.well-known/security.txt")).status, 200); const from = (origin) => fetch(s.base + "/api/auth/parent/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: "{}" });
    assert.equal((await from("https://evil.example")).status, 403); assert.equal((await from("https://good.example")).status, 401); assert.equal((await from(s.base)).status, 401);
  } finally { s.proc.kill(); } });

test("a public example secret stops the server; an older database gets the new columns and keeps its families", { skip: !!process.env.LQ_TEST_MYSQL_URL }, async () => {
  const bad = await start({ JWT_SECRET: "put-a-long-random-text-here" }); assert.ok(bad.dead && /JWT_SECRET is an example/.test(bad.log()));
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lq-old-")), "old.sqlite"); const bcrypt = require("bcryptjs"); const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE parents (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE children (id TEXT PRIMARY KEY, parent_id TEXT NOT NULL REFERENCES parents(id) ON DELETE CASCADE, name TEXT NOT NULL, age INTEGER NOT NULL CHECK(age BETWEEN 4 AND 12), age_group TEXT NOT NULL, class TEXT, language TEXT NOT NULL DEFAULT 'en', avatar TEXT NOT NULL DEFAULT 'x', pin TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 0, overall_level INTEGER NOT NULL DEFAULT 1, streak_count INTEGER NOT NULL DEFAULT 0, last_active_date TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
  db.prepare("INSERT INTO parents (id, name, email, password_hash) VALUES ('p1', 'Old', 'old@example.com', ?)").run(bcrypt.hashSync("secret", 10)); db.prepare("INSERT INTO children (id, parent_id, name, age, age_group, pin, coins) VALUES ('c1', 'p1', 'Kid', 8, '7-9', '1234', 77)").run(); db.close();
  const s = await start({}, file); try {
    const p = await s.call("POST", "/api/auth/parent/login", { email: "old@example.com", password: "secret" }); assert.equal(p.status, 200, "an old short password still opens the old account"); const c = await s.call("POST", "/api/auth/child/login", { childId: "c1", pin: "1234" }); assert.equal(c.json.child.coins, 77);
    assert.equal((await s.call("POST", "/api/auth/child/create", { name: "Teen", age: 15, pin: "1234" }, p.json.token)).status, 201); const d = new DatabaseSync(file); assert.ok(bcrypt.getRounds(d.prepare("SELECT password_hash AS h FROM parents").get().h) >= 11); assert.match(d.prepare("SELECT pin FROM children WHERE id = 'c1'").get().pin, /^\$2/); assert.deepEqual(d.prepare("PRAGMA foreign_key_check").all(), []); d.close();
  } finally { s.proc.kill(); } });
