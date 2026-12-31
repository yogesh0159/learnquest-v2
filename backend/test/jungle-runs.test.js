// Jungle Run -> parent dashboard, tested against the REAL server on a temporary SQLite file.
// With TEST_MYSQL_URL set, the same test runs on MySQL / MariaDB (the production database); use an empty database.
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { readRun } = require("../routes/jungle-runs");

const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const DAY = 86400000;
async function startServer() {
  const port = await freePort(); const env = { ...process.env, PORT: String(port), HOST: "127.0.0.1", JWT_SECRET: "test_secret_for_jungle_runs", SQLITE_PATH: path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lq-jr-")), "test.sqlite") };
  for (const k of ["NODE_ENV", "MYSQL_URL", "DATABASE_URL", "MYSQLHOST"]) delete env[k]; if (process.env.TEST_MYSQL_URL) env.MYSQL_URL = process.env.TEST_MYSQL_URL;
  const proc = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { env, stdio: ["ignore", "pipe", "pipe"] }); let log = ""; proc.stdout.on("data", (d) => (log += d)); proc.stderr.on("data", (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) return { proc, base }; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
  proc.kill(); throw new Error("server did not start:\n" + log);
}
const call = async (base, method, url, body, token) => { const r = await fetch(base + url, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => ({})) }; };

test("readRun accepts a real run, refuses impossible ones and ignores unknown subjects", () => {
  const ok = { runId: "abcdefgh-1", durationSeconds: 100, distance: 900, score: 1200, coins: 60, bestStreak: 99, grade: 9, tally: { math: { right: 3, wrong: 1 }, shapes: { right: 1, wrong: 0 }, hacking: { right: 50, wrong: 0 }, __proto__: { right: 9 } } };
  const { run } = readRun(ok); assert.equal(run.correct, 4); assert.equal(run.attempted, 5); assert.equal(run.bestStreak, 5); assert.equal(run.grade, 3); assert.deepEqual(run.subjects.map((s) => s.id), ["math", "shapes"]);
  for (const bad of [{ runId: "" }, { runId: "a b; DROP" }, { distance: 99999 }, { coins: 5000 }, { tally: { math: { right: 500, wrong: 0 } } }]) assert.ok(readRun({ ...ok, ...bad }).error, JSON.stringify(bad));
  assert.ok(readRun(undefined).error); assert.ok(readRun({ ...ok, tally: "x", score: "NaN" }).run);
  const now = Date.UTC(2026, 5, 10, 12); assert.equal(readRun({ ...ok, playedAt: now - 2 * DAY }, now).run.day, "2026-06-08"); assert.equal(readRun({ ...ok, playedAt: now + DAY }, now).run.day, "2026-06-10"); assert.equal(readRun({ ...ok, playedAt: now - 90 * DAY }, now).run.day, "2026-06-10");
});

test("every subject a player can choose in the game is stored under the same id on the server", () => {
  const src = fs.readFileSync(path.join(__dirname, "../../frontend/js/game/jungle-run/profile.js"), "utf8"); const ids = [...src.slice(src.indexOf("SUBJECTS = "), src.indexOf("});", src.indexOf("SUBJECTS = "))).matchAll(/(\w+): "/g)].map((m) => m[1]); assert.equal(ids.length, 15);
  const { run } = readRun({ runId: "abcdefgh-2", durationSeconds: 600, tally: Object.fromEntries(ids.map((id) => [id, { right: 1, wrong: 0 }])) }); assert.deepEqual(run.subjects.map((s) => s.id).sort(), [...ids].sort());
});

test("a child's runs reach the parent dashboard: once each, for the right child, without giving shop coins", async () => {
  const { proc, base } = await startServer();
  try {
    const P = (await call(base, "POST", "/api/auth/parent/signup", { name: "P", email: `p${Date.now()}@example.com`, password: "mango-tree-1", consent: true })).json.token;
    const kid = async (name) => { const c = (await call(base, "POST", "/api/auth/child/create", { name, age: 7, pin: "1234", language: "mr" }, P)).json.child; return { ...c, token: (await call(base, "POST", "/api/auth/child/login", { childId: c.id, pin: "1234" })).json.token }; };
    const a = await kid("A"), b = await kid("B"); const post = (body, t) => call(base, "POST", "/api/game/jungle-run", body, t); const dash = async (c) => (await call(base, "GET", `/api/parent/dashboard/${c.id}`, null, P)).json;
    const run = { runId: "run-0001", durationSeconds: 130, distance: 1100, score: 1500, coins: 40, bestStreak: 3, grade: 1, playedAt: Date.now(), tally: { math: { right: 4, wrong: 1 }, shapes: { right: 1, wrong: 3 } } };

    assert.equal((await dash(a)).jungleRun.runs, 0); assert.equal((await post(run)).status, 401); assert.equal((await post(run, P)).status, 403); assert.equal((await post({ ...run, distance: 90000 }, a.token)).status, 400);
    const first = await post(run, a.token); assert.equal(first.status, 201); assert.equal(first.json.streak, 1);
    const twice = await post(run, a.token); assert.equal(twice.status, 200); assert.equal(twice.json.duplicate, true);
    assert.equal((await post({ ...run, runId: "run-0002", playedAt: Date.now() - 2 * DAY, score: 90, distance: 100, coins: 5, tally: { math: { right: 0, wrong: 1 } } }, a.token)).status, 201);
    assert.equal((await post({ ...run, runId: "run-0003", playedAt: Date.now() - 20 * DAY, tally: { math: { right: 1, wrong: 0 } } }, a.token)).status, 201);

    const d = await dash(a), j = d.jungleRun; assert.deepEqual({ runs: j.runs, best: j.bestScore, far: j.bestDistance, c: j.correct, n: j.attempted }, { runs: 3, best: 1500, far: 1100, c: 6, n: 11 });
    assert.deepEqual(j.subjects.map((s) => [s.id, s.correct, s.attempted]), [["math", 5, 7], ["shapes", 1, 4]]); assert.equal(d.overallAccuracy, 55);
    assert.equal(d.learningPlan.weekly.activeDays, 2, "the run of 20 days ago is not part of this week"); assert.equal(d.learningPlan.weekly.questionsAttempted, 10); assert.equal(d.learningPlan.weekly.gameMinutes, 6);
    assert.ok(d.learningPlan.focusTopics.some((f) => f.topic === "Shapes")); assert.equal(d.child.coins, 0); assert.equal(d.child.xp, 0); assert.equal(d.child.streak_count, 1);
    assert.equal((await dash(b)).jungleRun.runs, 0); assert.equal((await post(run, b.token)).status, 201, "the same run id of another child is another run");
    assert.equal((await call(base, "DELETE", `/api/parent/child/${b.id}`, null, P)).status, 200); assert.equal((await post({ ...run, runId: "run-0009" }, b.token)).status, 401);
  } finally { proc.kill(); }
});
