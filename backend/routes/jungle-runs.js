// Runs of the main 3D game (Jungle Run) for a signed-in child, so that the parent dashboard shows what the child really played.
// The game makes its own questions on the device, therefore these numbers are progress information only:
// they never give XP or shop coins (those still come only from runs the server checks itself, see game.js).
const express = require("express");
const { nanoid } = require("nanoid");
const db = require("../db");
const { requireAuth } = require("../utils/auth");
const asyncRoute = require("../utils/async-route");
const { writeLimiter } = require("../utils/rate-limit");

const router = express.Router();
const SUBJECTS = Object.freeze({ math: "Maths", patterns: "Patterns", spelling: "Spelling", science: "Science", shapes: "Shapes",
  count: "Counting", compare: "Big and small", money: "Money", time: "Time", percent: "Percent in daily life", logic: "Everyday planning", life: "Life and safety", gk: "Rights and everyday India", tech: "Technology", why: "How and why" });      // the same ids as SUBJECTS in frontend/js/game/jungle-run/profile.js
const DAY = 86400000;
const whole = (v, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : min; };
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Checks and tidies one reported run. Impossible numbers are refused, never "repaired". */
function readRun(body, nowMs = Date.now()) {
  const runId = String(body?.runId || "").trim();
  if (!/^[\w-]{8,64}$/.test(runId)) return { error: "runId is required" };
  const seconds = whole(body.durationSeconds, 1, 4 * 3600);
  const distance = whole(body.distance, 0, 1000000); const score = whole(body.score, 0, 100000000); const coins = whole(body.coins, 0, 100000);
  const subjects = []; let correct = 0, attempted = 0;
  for (const id of Object.keys(SUBJECTS)) {
    const row = body.tally && typeof body.tally === "object" ? body.tally[id] : null; if (!row || typeof row !== "object") continue;
    const right = whole(row.right, 0, 5000), wrong = whole(row.wrong, 0, 5000); if (right + wrong === 0) continue;
    subjects.push({ id, correct: right, attempted: right + wrong }); correct += right; attempted += right + wrong;
  }
  if (distance > seconds * 20 + 100) return { error: "Distance exceeds run duration" };                     // top speed of the game is 17 m/s
  if (coins > distance * 2 + 100) return { error: "Coins exceed run distance" };
  if (attempted > seconds / 2 + 5) return { error: "Too many answers for the run duration" };
  let playedAt = Number(body.playedAt); if (!Number.isFinite(playedAt) || playedAt > nowMs || playedAt < nowMs - 30 * DAY) playedAt = nowMs;      // a run played offline counts for the day it was played
  return { run: { runId, seconds, distance, score, coins, correct, attempted, subjects, bestStreak: whole(body.bestStreak, 0, attempted), grade: whole(body.grade, 1, 3), day: utcDay(playedAt) } };
}

router.post("/", requireAuth("child"), writeLimiter, asyncRoute(async (req, res) => {
  const { run, error } = readRun(req.body);
  if (error) return res.status(400).json({ error });
  const childId = req.user.id;
  const result = await db.transaction(async (tx) => {
    const child = await tx.one("SELECT id, streak_count, last_active_date FROM children WHERE id = ?", [childId]);
    if (!child) { const err = new Error("This child profile no longer exists"); err.status = 410; throw err; }
    if (await tx.one("SELECT id FROM jungle_runs WHERE child_id = ? AND client_run_id = ?", [childId, run.runId])) return { ok: true, duplicate: true };

    await tx.run(`
      INSERT INTO jungle_runs (id, child_id, client_run_id, score, distance, coins, correct, attempted, best_streak, grade, duration_seconds, played_on)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [`jr_${nanoid(14)}`, childId, run.runId, run.score, run.distance, run.coins, run.correct, run.attempted, run.bestStreak, run.grade, run.seconds, run.day]);

    for (const s of run.subjects) {
      const r = await tx.run("UPDATE jungle_subject_stats SET correct = correct + ?, attempted = attempted + ? WHERE child_id = ? AND subject = ?", [s.correct, s.attempted, childId, s.id]);
      if (!r.changes) await tx.run("INSERT INTO jungle_subject_stats (id, child_id, subject, correct, attempted) VALUES (?, ?, ?, ?, ?)", [`js_${nanoid(12)}`, childId, s.id, s.correct, s.attempted]);
    }

    const minutes = Math.min(240, Math.max(1, Math.ceil(run.seconds / 60)));
    const day = await tx.run("UPDATE daily_activity SET questions_attempted = questions_attempted + ?, questions_correct = questions_correct + ?, minutes_game = minutes_game + ? WHERE child_id = ? AND activity_date = ?", [run.attempted, run.correct, minutes, childId, run.day]);
    if (!day.changes) await tx.run("INSERT INTO daily_activity (id, child_id, activity_date, questions_attempted, questions_correct, minutes_game) VALUES (?, ?, ?, ?, ?, ?)", [`da_${nanoid(10)}`, childId, run.day, run.attempted, run.correct, minutes]);

    // The day streak grows only for a run of today with at least one right answer (the same rule everywhere: one step a day).
    const now = Date.now(), today = utcDay(now), last = child.last_active_date ? String(child.last_active_date).slice(0, 10) : null; let streak = Number(child.streak_count || 0);
    if (run.correct > 0 && run.day === today && last !== today) {
      streak = last === utcDay(now - DAY) ? streak + 1 : 1;
      await tx.run("UPDATE children SET streak_count = ?, last_active_date = ? WHERE id = ?", [streak, today, childId]);
    }
    return { ok: true, streak };
  });
  res.status(result.duplicate ? 200 : 201).json(result);
}));

/** Everything the parent dashboard shows about Jungle Run. */
async function jungleSummary(childId, api = db) {
  const total = await api.one(`
    SELECT COUNT(*) AS runs, COALESCE(MAX(score), 0) AS best_score, COALESCE(MAX(distance), 0) AS best_distance, COALESCE(SUM(correct), 0) AS correct,
      COALESCE(SUM(attempted), 0) AS attempted, COALESCE(SUM(duration_seconds), 0) AS seconds, MAX(played_on) AS last_played
    FROM jungle_runs WHERE child_id = ?`, [childId]);
  const rows = await api.all("SELECT subject, correct, attempted FROM jungle_subject_stats WHERE child_id = ? ORDER BY attempted DESC", [childId]);
  const attempted = Number(total?.attempted || 0), correct = Number(total?.correct || 0);
  return {
    runs: Number(total?.runs || 0), bestScore: Number(total?.best_score || 0), bestDistance: Number(total?.best_distance || 0), correct, attempted,
    accuracy: attempted ? Math.round((100 * correct) / attempted) : null, minutes: Math.round(Number(total?.seconds || 0) / 60), lastPlayed: total?.last_played ? String(total.last_played).slice(0, 10) : null,
    subjects: rows.map((r) => ({ id: r.subject, name: SUBJECTS[r.subject] || r.subject, correct: Number(r.correct || 0), attempted: Number(r.attempted || 0), accuracy: Number(r.attempted) ? Math.round((100 * Number(r.correct)) / Number(r.attempted)) : null })),
  };
}

module.exports = router;
module.exports.readRun = readRun;
module.exports.jungleSummary = jungleSummary;
