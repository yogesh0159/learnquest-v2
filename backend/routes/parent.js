const express = require("express");
const { nanoid } = require("nanoid");
const db = require("../db");
const { requireAuth, signToken, hashPin, hashPassword, verifyPassword } = require("../utils/auth");
const guard = require("../utils/login-guard");
const logger = require("../utils/logger");
const mail = require("../utils/mail");
const asyncRoute = require("../utils/async-route");
const { authLimiter, writeLimiter } = require("../utils/rate-limit");
const { cleanText, isValidPin, passwordProblem, clampInt } = require("../utils/validate");
const { jungleSummary } = require("./jungle-runs");

const router = express.Router();

async function ownsChild(parentId, childId, dbApi = db) {
  return dbApi.one("SELECT id FROM children WHERE id = ? AND parent_id = ?", [childId, parentId]);
}

function pct(correct, attempted) {
  const a = Number(attempted || 0);
  return a ? Math.round((Number(correct || 0) / a) * 100) : null;
}

function buildLearningPlan({ subjectStats, topicStats, last7 }) {
  const weekly = last7.reduce((acc, row) => {
    acc.questionsAttempted += Number(row.questions_attempted || 0);
    acc.questionsCorrect += Number(row.questions_correct || 0);
    acc.gameMinutes += Number(row.minutes_game || 0);
    const active = Number(row.questions_attempted || 0) > 0 || Number(row.minutes_game || 0) > 0;
    if (active) acc.activeDays += 1;
    return acc;
  }, { questionsAttempted: 0, questionsCorrect: 0, gameMinutes: 0, activeDays: 0 });
  weekly.accuracy = pct(weekly.questionsCorrect, weekly.questionsAttempted);

  const normalizedSubjects = subjectStats.map((row) => ({
    subject: row.name_en,
    attempted: Number(row.attempted || 0),
    correct: Number(row.correct || 0),
    accuracy: pct(row.correct, row.attempted),
  }));

  const normalizedTopics = topicStats.map((row) => ({
    topic: row.topic,
    subject: row.subject,
    attempted: Number(row.attempted || 0),
    correct: Number(row.correct || 0),
    accuracy: pct(row.correct, row.attempted),
  }));

  const focusTopics = normalizedTopics
    .filter((row) => row.attempted >= 2 && row.accuracy !== null && row.accuracy < 70)
    .sort((a, b) => (a.accuracy - b.accuracy) || (b.attempted - a.attempted))
    .slice(0, 3);

  const strongSubjects = normalizedSubjects
    .filter((row) => row.attempted >= 4 && row.accuracy !== null && row.accuracy >= 80)
    .sort((a, b) => b.accuracy - a.accuracy)
    .slice(0, 3);

  let momentum = "building";
  if (weekly.activeDays >= 5) momentum = "strong";
  else if (weekly.activeDays <= 1) momentum = "needs_routine";

  let dailyPracticeMinutes = 10;
  if (focusTopics.length >= 2) dailyPracticeMinutes = 15;
  else if (weekly.questionsAttempted < 12) dailyPracticeMinutes = 12;

  return {
    weekly,
    focusTopics,
    strongSubjects,
    momentum,
    dailyPracticeMinutes,
    hasEnoughData: weekly.questionsAttempted >= 5,
  };
}

router.get("/dashboard/:childId", requireAuth("parent"), asyncRoute(async (req, res) => {
  if (!(await ownsChild(req.user.id, req.params.childId))) {
    return res.status(403).json({ error: "Not your child profile" });
  }

  const childRow = await db.one("SELECT * FROM children WHERE id = ?", [req.params.childId]);
  const subjectStats = await db.all(`
    SELECT s.id AS subject_id, s.name_en,
      COUNT(ql.id) AS attempted,
      COALESCE(SUM(ql.correct), 0) AS correct
    FROM question_log ql
    JOIN questions q ON q.id = ql.question_id
    JOIN subjects s ON s.id = q.subject_id
    WHERE ql.child_id = ?
    GROUP BY s.id, s.name_en
  `, [req.params.childId]);

  const topicStats = await db.all(`
    SELECT q.topic, s.name_en AS subject,
      COUNT(ql.id) AS attempted,
      COALESCE(SUM(ql.correct), 0) AS correct
    FROM question_log ql
    JOIN questions q ON q.id = ql.question_id
    JOIN subjects s ON s.id = q.subject_id
    WHERE ql.child_id = ?
    GROUP BY q.topic, s.name_en
    HAVING COUNT(ql.id) >= 2
  `, [req.params.childId]);

  const weakTopics = topicStats
    .map((row) => {
      const attempted = Number(row.attempted || 0);
      const correct = Number(row.correct || 0);
      return { ...row, attempted, correct, accuracy: attempted ? Math.round((correct / attempted) * 100) : 0 };
    })
    .filter((row) => row.accuracy < 60)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted);

  const last7 = await db.all(`
    SELECT * FROM daily_activity WHERE child_id = ? AND activity_date >= ?
    ORDER BY activity_date DESC LIMIT 7
  `, [req.params.childId, new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10)]);      // the last 7 calendar days, not the last 7 days with activity

  const runnerRows = await db.all(`
    SELECT l.world_id, w.name_en AS world_name, w.sort_order AS world_sort_order,
      l.level_number, l.name_en, s.best_score, s.best_stars, s.best_accuracy, s.runs_completed
    FROM level_run_stats s
    JOIN game_levels l ON l.id = s.level_id
    JOIN worlds w ON w.id = l.world_id
    WHERE s.child_id = ?
    ORDER BY w.sort_order ASC, l.level_number ASC
  `, [req.params.childId]);
  const runTotals = await db.one(`
    SELECT COUNT(*) AS total_runs, COALESCE(SUM(obstacles_dodged), 0) AS obstacles_dodged,
      COALESCE(MAX(score), 0) AS best_score, COALESCE(MAX(stars_earned), 0) AS best_stars
    FROM game_runs WHERE child_id = ?
  `, [req.params.childId]);
  const missionRows = await db.all(`
    SELECT a.mission_id, a.skill, COUNT(*) AS attempts, COALESCE(SUM(a.correct), 0) AS correct,
      MAX(a.answered_at) AS last_practised_at,
      COUNT(DISTINCT CASE WHEN ms.status = 'completed' THEN ms.id END) AS sessions_completed
    FROM mission_attempts a JOIN mission_sessions ms ON ms.id = a.session_id
    WHERE a.child_id = ? GROUP BY a.mission_id, a.skill ORDER BY a.mission_id, a.skill
  `, [req.params.childId]);

  const normalizedStats = subjectStats.map((row) => ({
    subject: row.name_en,
    attempted: Number(row.attempted || 0),
    correct: Number(row.correct || 0),
  }));
  // The main game (Jungle Run) counts too: accuracy, subjects to practise and strengths come from everything the child played.
  const jungleRun = await jungleSummary(req.params.childId);
  const totalAttempted = normalizedStats.reduce((sum, row) => sum + row.attempted, 0) + jungleRun.attempted;
  const totalCorrect = normalizedStats.reduce((sum, row) => sum + row.correct, 0) + jungleRun.correct;
  const learningPlan = buildLearningPlan({
    subjectStats: [...subjectStats, ...jungleRun.subjects.map((s) => ({ name_en: `Jungle Run ${s.name}`, attempted: s.attempted, correct: s.correct }))],
    topicStats: [...topicStats, ...jungleRun.subjects.map((s) => ({ topic: s.name, subject: "Jungle Run", attempted: s.attempted, correct: s.correct }))],
    last7,
  });

  res.json({
    child: {
      id: childRow.id,
      name: childRow.name,
      age: Number(childRow.age),
      language: childRow.language,
      avatar: childRow.avatar,
      xp: Number(childRow.xp || 0),
      coins: Number(childRow.coins || 0),
      overall_level: Number(childRow.overall_level || 1),
      streak_count: Number(childRow.streak_count || 0),
    },
    overallAccuracy: totalAttempted ? Math.round((totalCorrect / totalAttempted) * 100) : null,
    subjectStats: normalizedStats.map((row) => ({
      ...row,
      accuracy: row.attempted ? Math.round((row.correct / row.attempted) * 100) : null,
    })),
    weakTopics,
    learningPlan,
    jungleRun,
    last7Days: last7,
    runner: {
      totalRuns: Number(runTotals?.total_runs || 0),
      obstaclesDodged: Number(runTotals?.obstacles_dodged || 0),
      bestScore: Number(runTotals?.best_score || 0),
      bestStars: Number(runTotals?.best_stars || 0),
      levels: runnerRows.map((r) => ({
        world_id: r.world_id, world_name: r.world_name,
        level_number: Number(r.level_number), name: r.name_en, best_score: Number(r.best_score || 0),
        best_stars: Number(r.best_stars || 0), best_accuracy: Number(r.best_accuracy || 0), runs_completed: Number(r.runs_completed || 0),
      })),
    },
    realWorldMissions: missionRows.map((row) => {
      const attempts = Number(row.attempts || 0);
      const correct = Number(row.correct || 0);
      return {
        missionId: row.mission_id, skill: row.skill, attempts, correct,
        mistakes: Math.max(0, attempts - correct),
        accuracy: attempts ? Math.round((correct / attempts) * 100) : null,
        sessionsCompleted: Number(row.sessions_completed || 0),
        lastPractisedAt: row.last_practised_at || null,
      };
    }),
  });
}));

router.post("/tasks", requireAuth("parent"), writeLimiter, asyncRoute(async (req, res) => {
  const childId = String(req.body?.childId || "");
  const title = cleanText(req.body?.title, { maxLength: 160 });
  const description = cleanText(req.body?.description, { maxLength: 1000 });
  const rewardType = "coins";
  const rewardValue = clampInt(req.body?.rewardValue, 0, 10000, 0);

  if (!(await ownsChild(req.user.id, childId))) return res.status(403).json({ error: "Not your child profile" });
  if (!title) return res.status(400).json({ error: "title is required" });
  const open = await db.one("SELECT COUNT(*) AS n FROM parent_tasks WHERE child_id = ?", [childId]);
  if (Number(open?.n || 0) >= 500) return res.status(409).json({ error: "This profile already has 500 tasks", code: "TOO_MANY_TASKS" });

  const id = `task_${nanoid(10)}`;
  await db.run(`
    INSERT INTO parent_tasks (id, parent_id, child_id, title, description, reward_type, reward_value)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [id, req.user.id, childId, title, description, rewardType, rewardValue]);

  res.status(201).json({ ok: true, taskId: id });
}));

router.post("/tasks/:id/review", requireAuth("parent"), asyncRoute(async (req, res) => {
  const decision = String(req.body?.decision || "").trim().toLowerCase();
  if (!["approve", "reject"].includes(decision)) {
    return res.status(400).json({ error: "decision must be approve or reject" });
  }

  const result = await db.transaction(async (tx) => {
    const task = await tx.one(
      "SELECT * FROM parent_tasks WHERE id = ? AND parent_id = ?",
      [req.params.id, req.user.id]
    );
    if (!task) { const err = new Error("Task not found"); err.status = 404; throw err; }

    if (decision === "reject") {
      if (task.status === "completed") {
        const err = new Error("Approved tasks cannot be sent back"); err.status = 409; throw err;
      }
      if (task.status !== "submitted") {
        return { ok: true, status: task.status, noChange: true };
      }
      await tx.run(
        "UPDATE parent_tasks SET status = ?, completed_at = NULL WHERE id = ? AND parent_id = ?",
        ["pending", task.id, req.user.id]
      );
      return { ok: true, status: "pending", rewardReleased: false };
    }

    if (task.status === "completed") {
      const child = await tx.one("SELECT coins FROM children WHERE id = ?", [task.child_id]);
      return { ok: true, status: "completed", alreadyApproved: true, newCoins: Number(child?.coins || 0) };
    }
    if (task.status !== "submitted") {
      const err = new Error("The child must submit this task before it can be approved");
      err.status = 409;
      throw err;
    }

    // The status transition and reward happen in the same transaction. Because
    // only submitted tasks can reach this branch, repeated approval cannot pay twice.
    // "AND status = 'submitted'" also holds when two approvals arrive at the same moment.
    const approved = await tx.run(
      "UPDATE parent_tasks SET status = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ? AND parent_id = ? AND status = 'submitted'",
      ["completed", task.id, req.user.id]
    );
    if (!approved.changes) { const err = new Error("This task was already reviewed"); err.status = 409; throw err; }
    if (task.reward_type === "coins") {
      await tx.run(
        "UPDATE children SET coins = coins + ? WHERE id = ?",
        [Math.max(0, Number(task.reward_value || 0)), task.child_id]
      );
    }
    const child = await tx.one("SELECT coins FROM children WHERE id = ?", [task.child_id]);
    return {
      ok: true,
      status: "completed",
      rewardReleased: true,
      rewardType: task.reward_type,
      rewardValue: Number(task.reward_value || 0),
      newCoins: Number(child?.coins || 0),
    };
  });

  res.json(result);
}));

router.get("/tasks/:childId", requireAuth("parent"), asyncRoute(async (req, res) => {
  if (!(await ownsChild(req.user.id, req.params.childId))) return res.status(403).json({ error: "Not your child profile" });
  const tasks = await db.all(
    "SELECT * FROM parent_tasks WHERE child_id = ? ORDER BY created_at DESC",
    [req.params.childId]
  );
  res.json({ tasks });
}));

// ---------------------------------------------------------------------------
// Account security.  Dangerous steps ask for the password again, so that a phone left open is not enough; wrong tries lock like at the login.
// ---------------------------------------------------------------------------
async function confirmOwner(req, res, given) {
  const key = guard.keyFor("re", req.user.id); const wait = await guard.lockedFor([key]);
  if (wait) { guard.lockedAnswer(res, wait); return null; }
  const parent = await db.one("SELECT * FROM parents WHERE id = ?", [req.user.id]);
  if (!parent) { res.status(404).json({ error: "This account does not exist (it may already be deleted).", code: "ACCOUNT_GONE" }); return null; }
  const password = typeof given === "string" ? given.slice(0, 200) : "";
  if (!password || !(await verifyPassword(password, parent.password_hash))) {
    await guard.failed("parentAddress", key); res.status(403).json({ error: "That password is not correct.", code: "WRONG_PASSWORD" }); return null;
  }
  await guard.clear(key); return parent;
}

// New password: every other device is signed out; this one gets a fresh login.
router.post("/password", authLimiter, requireAuth("parent"), asyncRoute(async (req, res) => {
  const parent = await confirmOwner(req, res, req.body?.currentPassword); if (!parent) return;
  const problem = passwordProblem(req.body?.newPassword, parent) || (req.body.newPassword === req.body.currentPassword ? "Please choose a new password" : null);
  if (problem) return res.status(400).json({ error: problem, code: "WEAK_PASSWORD" });
  await db.run("UPDATE parents SET password_hash = ?, token_version = token_version + 1 WHERE id = ?", [await hashPassword(req.body.newPassword), parent.id]);
  await db.run("DELETE FROM password_resets WHERE parent_id = ?", [parent.id]);
  logger.info({ event: "parent_password_changed" }, "security");
  mail.send(parent.email, "changed", ["en", "hi", "mr"].includes(req.body?.language) ? req.body.language : "en", parent.name, "/parent.html");
  const tv = Number((await db.one("SELECT token_version FROM parents WHERE id = ?", [parent.id])).token_version);
  res.json({ ok: true, token: signToken({ id: parent.id, role: "parent", tv }) });
}));

// New PIN for one profile (forgotten, or somebody else knows it): unlocks the profile and ends its older logins.
router.post("/child/:childId/pin", requireAuth("parent"), writeLimiter, asyncRoute(async (req, res) => {
  if (!(await ownsChild(req.user.id, req.params.childId))) return res.status(403).json({ error: "Not your child profile" });
  if (!isValidPin(req.body?.pin)) return res.status(400).json({ error: "A 4-digit PIN is required" });
  await db.run("UPDATE children SET pin = ?, token_version = token_version + 1 WHERE id = ? AND parent_id = ?", [await hashPin(String(req.body.pin).trim()), req.params.childId, req.user.id]);
  await guard.clear(guard.keyFor("pin", req.params.childId));
  res.json({ ok: true });
}));

// Everything that is stored about the family, as one file (a person's right to see their data). Never the password or PIN hashes.
router.get("/export", requireAuth("parent"), writeLimiter, asyncRoute(async (req, res) => {
  const parent = await db.one("SELECT id, name, email, created_at, consent_at, consent_version FROM parents WHERE id = ?", [req.user.id]);
  const children = await db.all("SELECT id, name, age, class, language, avatar, xp, coins, overall_level, streak_count, last_active_date, created_at FROM children WHERE parent_id = ?", [req.user.id]);
  for (const child of children) for (const table of ["daily_activity", "jungle_runs", "jungle_subject_stats", "question_log", "level_run_stats", "child_level_progress", "child_rewards", "parent_tasks", "mission_attempts"]) {
    child[table] = (await db.all(`SELECT * FROM ${table} WHERE child_id = ?`, [child.id])).map(({ child_id, parent_id, ...row }) => row);
  }
  res.setHeader("Content-Disposition", 'attachment; filename="learnquest-my-data.json"');
  res.json({ exportedAt: new Date().toISOString(), parent, children });
}));

// ---------------------------------------------------------------------------
// Data deletion (Google Play "account deletion" rule + a parent's right to remove a child's data).
// Every table that holds personal or progress data points at children / parents with ON DELETE CASCADE,
// and the children are removed explicitly first, so nothing is left behind even if a database ignores a cascade.
// ---------------------------------------------------------------------------

// Delete ONE child profile and everything about that child (progress, answers, runs, rewards, tasks).
router.delete("/child/:childId", requireAuth("parent"), asyncRoute(async (req, res) => {
  if (!(await ownsChild(req.user.id, req.params.childId))) return res.status(403).json({ error: "Not your child profile" });
  await db.transaction(async (tx) => {
    await tx.run("DELETE FROM children WHERE id = ? AND parent_id = ?", [req.params.childId, req.user.id]);
  });
  await guard.clear(guard.keyFor("pin", req.params.childId));
  res.json({ ok: true, deleted: "child" });
}));

// Delete the WHOLE parent account: the parent, every child profile and all their data. The password is asked again
// so that a phone left open cannot erase a family's data. A wrong password answers 403 (not 401: the web / app code
// signs people out on 401).
router.delete("/account", authLimiter, requireAuth("parent"), asyncRoute(async (req, res) => {
  const checked = await confirmOwner(req, res, req.body?.password); if (!checked) return;
  const parent = checked;
  await db.transaction(async (tx) => {
    await tx.run("DELETE FROM children WHERE parent_id = ?", [parent.id]);
    await tx.run("DELETE FROM parents WHERE id = ?", [parent.id]);
  });
  await guard.clear(guard.keyFor("pe", parent.email), guard.keyFor("re", parent.id));
  res.json({ ok: true, deleted: "account" });
}));

module.exports = router;
module.exports.buildLearningPlan = buildLearningPlan;
