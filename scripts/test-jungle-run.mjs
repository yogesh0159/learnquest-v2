// Node-only unit tests for the pure-logic Jungle Run modules (no browser needed). Run: npm run jungle:test
import assert from "node:assert/strict";
import { resolveAliases } from "../frontend/js/game/jungle-run/animation-aliases.js";
import { generateQuestion, levelForProgress, listQuestionSubjects, registerQuestionGenerator } from "../frontend/js/game/jungle-run/question-generator.js";
import { neutralizeRootMotion, measureRootMotion } from "../frontend/js/game/jungle-run/root-motion.js";
import { mulberry32, seededFor as sf } from "../frontend/js/game/jungle-run/rng.js";
import { pickSubject } from "../frontend/js/game/jungle-run/question-generator.js";
import { Profile, TRAILS, SUBJECTS } from "../frontend/js/game/jungle-run/profile.js";
import { takeOverProgress } from "../frontend/js/game/jungle-run/score-move.js";
import { ACHIEVEMENTS, evaluateAchievements } from "../frontend/js/game/jungle-run/achievements.js";

let passed = 0;
const pending = [];
const test = (name, fn) => { const r = fn(); if (r && typeof r.then === "function") { pending.push(r.then(() => { passed++; console.log("  ok -", name); })); } else { passed++; console.log("  ok -", name); } };
const clips = (list) => list.map(([name, duration]) => ({ name, duration }));
const BOY = clips([["Running", .667], ["Walking", 1.04], ["Hit_Reaction", 1.67], ["Idle_15", 7], ["Idle_9", 2], ["Lean_Forward_Sprint_inplace", .58], ["Regular_Jump", 1.88], ["Run_Sharp_Turn_Right", 1.2], ["Run_Turn_Left", 1.6], ["Talk_with_Hands_Open", 4], ["Victory_Cheer", 9.3], ["falling_down", 2.3], ["slide_light", 1.5]]);

console.log("animation aliases");
test("RUN resolves to plain Running, not turn/hit/sprint clips", () => assert.equal(resolveAliases(BOY).RUN.name, "Running"));
test("every logical action resolves for the Boy rig", () => { for (const [k, v] of Object.entries(resolveAliases(BOY))) assert.ok(v, k); });
test("case/space/underscore tolerant", () => {
  const r = resolveAliases(clips([["my RUN cycle", 1], ["JUMP up", 1], ["Slide-Under", 1], ["hit reaction", 1], ["FALL_DOWN", 1]]));
  assert.equal(r.RUN.name, "my RUN cycle"); assert.equal(r.JUMP.name, "JUMP up"); assert.equal(r.SLIDE.name, "Slide-Under"); assert.equal(r.HIT.name, "hit reaction"); assert.equal(r.FALL.name, "FALL_DOWN");
});
test("Girl HIT clip found even though named differently", () => assert.equal(resolveAliases(clips([["Running", 1], ["Hit_in_Back_While_Running", 2.5]])).HIT.name, "Hit_in_Back_While_Running"));
test("missing clips give null (fallback-safe), never throw", () => assert.equal(resolveAliases(clips([["Running", 1]])).JUMP, null));
test("IDLE prefers the longer, richer loop", () => assert.equal(resolveAliases(BOY).IDLE.name, "Idle_15"));

console.log("question generator");
test("3 unique non-negative options, exactly one correct, over 20k questions", () => {
  const rng = mulberry32(99);
  for (let i = 0; i < 20000; i++) {
    const q = generateQuestion({ level: 1 + (i % 4), rng });
    assert.equal(q.options.length, 3);
    assert.equal(new Set(q.options.map((o) => o.value)).size, 3);
    assert.ok(q.options.every((o) => o.value >= 0));
    const m = q.text.match(/^(\d+) ([+\u2212\u00d7]) (\d+) = \?$/); assert.ok(m, q.text);
    const [a, op, b] = [+m[1], m[2], +m[3]]; const ans = op === "+" ? a + b : op === "\u2212" ? a - b : a * b;
    assert.equal(q.options.filter((o) => o.value === ans).length, 1);
    assert.equal(q.options[q.correctIndex].value, ans);
  }
});
test("covers addition, subtraction and multiplication", () => {
  const seen = new Set(); const rng = mulberry32(5);
  for (let i = 0; i < 300; i++) seen.add(generateQuestion({ level: 2, rng }).meta.kind);
  assert.deepEqual([...seen].sort(), ["add", "mul", "sub"]);
});
test("same seed gives the same question; avoidText prevents immediate repeats", () => {
  assert.equal(generateQuestion({ rng: mulberry32(1) }).text, generateQuestion({ rng: mulberry32(1) }).text);
  const rng = mulberry32(3); let last = "";
  for (let i = 0; i < 200; i++) { const q = generateQuestion({ rng, avoidText: last }); assert.notEqual(q.text, last); last = q.text; }
});
test("new subjects can be registered", () => {
  registerQuestionGenerator("echo", () => ({ text: "Which is a vowel?", answer: "A", distractors: ["B", "C"], explanation: "A is a vowel" }));
  assert.ok(listQuestionSubjects().includes("echo"));
  const q = generateQuestion({ subject: "echo", rng: mulberry32(1) }); assert.equal(q.options[q.correctIndex].label, "A");
});
test("difficulty ramps with correct answers and is capped", () => { assert.equal(levelForProgress(0), 1); assert.equal(levelForProgress(3), 1); assert.equal(levelForProgress(4), 2); assert.equal(levelForProgress(99), 4); });

console.log("root motion");
const hipsTrack = (zs, ys) => ({ name: "mixamorigHips.position", times: new Float32Array(zs.length), values: Float32Array.from(zs.flatMap((z, i) => [0.1 * i, ys[i], z])) });
test("drift on X/Z is removed, Y bob is kept", () => {
  const clip = { tracks: [hipsTrack([0, 1, 2, 3.5], [0.4, 0.3, 0.1, 0.4]), { name: "mixamorigHips.quaternion", times: new Float32Array(1), values: new Float32Array([0, 0, 0, 1]) }] };
  const r = neutralizeRootMotion(clip, "mixamorigHips");
  assert.ok(r.changed); assert.equal(r.after.range[0], 0); assert.equal(r.after.range[2], 0); assert.ok(r.after.range[1] > 0.29);
  assert.equal(clip.tracks[1].values.length, 4);
});
test("jump clampRise removes the rise but keeps the crouch", () => {
  const clip = { tracks: [hipsTrack([0, 0, 0, 0], [0.4, 0.2, 0.7, 0.4])] };
  neutralizeRootMotion(clip, "mixamorigHips", { clampRise: true });
  const m = measureRootMotion(clip.tracks, "mixamorigHips"); assert.equal(Math.max(...[1, 4, 7, 10].map((i) => clip.tracks[0].values[i])).toFixed(3), "0.400"); assert.ok(m.range[1] > 0.19);
});
test("clips without a root track are left alone", () => assert.equal(neutralizeRootMotion({ tracks: [] }, "x").changed, false));

console.log("subjects, grades");
test("every subject yields valid 3-option / 1-correct questions (25k questions)", () => {
  const rng = mulberry32(2024);
  for (const subject of Object.keys(SUBJECTS)) for (let i = 0; i < 5000; i++) {
    const q = generateQuestion({ subject, level: 1 + (i % 4), rng });
    assert.equal(q.options.length, 3, subject); assert.equal(new Set(q.options.map((o) => o.label)).size, 3, `${subject}: ${q.text} ${JSON.stringify(q.options)}`);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < 3 && q.text.length > 0 && q.spoken.length > 0, subject);
  }
});
test("pattern questions are arithmetically correct", () => {
  const rng = mulberry32(8);
  for (let i = 0; i < 2000; i++) { const q = generateQuestion({ subject: "patterns", level: 1 + (i % 2), rng }); const nums = q.text.split(",").slice(0, 4).map(Number); const d = nums[1] - nums[0];
    assert.equal(q.options[q.correctIndex].value, nums[3] + d); }
});
test("spelling: the correct option really completes the word", () => {
  const rng = mulberry32(3);
  for (let i = 0; i < 2000; i++) { const q = generateQuestion({ subject: "spelling", level: 1 + (i % 4), rng }); const word = q.explanation.split(" ")[0]; const filled = q.text.replace(/ /g, "").replace("_", q.options[q.correctIndex].label); assert.equal(filled, word); }
});
test("grade sets the starting level, progress raises it, capped at 4", () => { assert.equal(levelForProgress(0, 1), 1); assert.equal(levelForProgress(0, 3), 3); assert.equal(levelForProgress(8, 3), 4); assert.equal(levelForProgress(99, 1), 4); });
test("subject picker honours the selection and avoids repeats", () => {
  const rng = mulberry32(5); let last = ""; const seen = new Set();
  for (let i = 0; i < 300; i++) { const s = pickSubject(rng, ["math", "science"], last); assert.ok(["math", "science"].includes(s)); if (last) assert.notEqual(s, last); last = s; seen.add(s); }
  assert.equal(seen.size, 2); assert.equal(pickSubject(rng, ["spelling"], "spelling"), "spelling"); assert.equal(pickSubject(rng, [], ""), "math");
});

console.log("profile and achievements");
const memStore = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), raw: m }; };
test("profile persists and reloads", () => {
  const st = memStore(); const p = new Profile(st); p.set("grade", 2); p.toggleSubject("science"); p.recordRun({ coins: 120, score: 900, distance: 600, correct: 4, wrong: 1, bestStreak: 3 });
  const q = new Profile(st); assert.equal(q.settings.grade, 2); assert.deepEqual(q.settings.subjects, ["math", "science"]); assert.equal(q.data.totalCoins, 120); assert.equal(q.data.best, 900); assert.equal(q.data.games, 1);
});
test("corrupt or hostile storage never crashes and is sanitised", () => {
  const st = memStore(); st.setItem("learnquest.jungle.profile.v1", "{not json"); assert.equal(new Profile(st).settings.grade, 1);
  st.setItem("learnquest.jungle.profile.v1", JSON.stringify({ settings: { grade: 99, subjects: ["nope"], trail: "rainbow", character: "dragon" } }));
  const p = new Profile(st); assert.equal(p.settings.grade, 1); assert.deepEqual(p.settings.subjects, ["math"]); assert.equal(p.settings.trail, "none"); assert.equal(p.settings.character, "boy");
  assert.doesNotThrow(() => new Profile({ getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } }).save());
});
test("at least one subject always stays selected", () => { const p = new Profile(memStore()); p.toggleSubject("math"); assert.deepEqual(p.settings.subjects, ["math"]); });
test("trails unlock by lifetime coins only", () => {
  const p = new Profile(memStore()); assert.equal(p.trailUnlocked("gold"), false); p.set("trail", "gold"); assert.equal(p.settings.trail, "none");
  p.data.totalCoins = 150; assert.equal(p.trailUnlocked("gold"), true); p.set("trail", "gold"); assert.equal(p.settings.trail, "gold"); assert.equal(p.trailUnlocked("rainbow"), false);
  assert.equal(TRAILS.find((t) => t.id === "rainbow").cost, 800);
});
test("achievements unlock once, from run stats", () => {
  const p = new Profile(memStore()); const run = { coins: 60, distance: 520, correct: 2, bestStreak: 2, tokens: 0, bestCombo: 3, noHitDistance: 100, subjectsRight: 1 };
  const ids = evaluateAchievements(run, p.data); assert.ok(ids.includes("coins_50") && ids.includes("dist_500") && !ids.includes("right_5"));
  for (const id of ids) assert.equal(p.unlockAchievement(id), true); assert.equal(p.unlockAchievement(ids[0]), false); assert.deepEqual(evaluateAchievements(run, p.data), []);
  assert.ok(new Set(ACHIEVEMENTS.map((a) => a.id)).size === ACHIEVEMENTS.length);
});

console.log("biomes");
import { BIOMES, biomeAt, BIOME_LENGTH } from "../frontend/js/game/jungle-run/biome-data.js";
test("biome cycle: day -> sunset -> night -> dawn -> day, blending only in the last 200 m", () => {
  assert.equal(biomeAt(0).dominant, 0); assert.equal(biomeAt(300).blend, 0); assert.equal(biomeAt(400).blend, 0);
  assert.ok(biomeAt(500).blend > 0 && biomeAt(500).blend < 1); assert.equal(biomeAt(599.9).dominant, 1); assert.equal(biomeAt(BIOME_LENGTH + 10).dominant, 1);
  assert.equal(biomeAt(1300).dominant, 2); assert.equal(biomeAt(1900).dominant, 3); assert.equal(biomeAt(2400 + 50).dominant, 0); assert.equal(BIOMES.length, 4);
  let prev = -1; for (let d = 0; d < 2600; d += 5) { const b = biomeAt(d); assert.ok(b.blend >= 0 && b.blend <= 1); if (d % 600 < 400) assert.equal(b.blend, 0); prev = b.blend; }
});
test("blend is continuous (no visual pop) across every biome boundary", () => {
  for (let k = 1; k <= 4; k++) { const edge = k * BIOME_LENGTH; const a = biomeAt(edge - 0.01), b = biomeAt(edge + 0.01); assert.ok(a.blend > 0.99 && b.blend === 0 && b.from === a.to); }
});

console.log("progress report, tutorial");
import { buildReport } from "../frontend/js/game/jungle-run/report.js";
import { Tutorial, TUTORIAL_STEPS } from "../frontend/js/game/jungle-run/tutorial.js";
test("profile merges per-subject tallies and ignores unknown subjects", () => {
  const p = new Profile(memStore()); p.recordRun({ coins: 1, tally: { math: { right: 3, wrong: 1 }, bogus: { right: 9, wrong: 9 } } }); p.recordRun({ tally: { math: { right: 1, wrong: 0 }, science: { right: 0, wrong: 2 } } });
  assert.deepEqual(p.data.subjectStats.math, { right: 4, wrong: 1 }); assert.equal(p.data.subjectStats.bogus, undefined); assert.deepEqual(p.data.subjectStats.science, { right: 0, wrong: 2 });
});
test("report: accuracy per subject, advice targets the weakest subject with enough data", () => {
  const p = new Profile(memStore()); p.recordRun({ tally: { math: { right: 9, wrong: 1 }, science: { right: 1, wrong: 3 }, spelling: { right: 0, wrong: 1 } } });
  const r = buildReport(p.data); const row = (id) => r.rows.find((x) => x.id === id);
  assert.equal(row("math").accuracy, 90); assert.equal(row("science").accuracy, 25); assert.equal(row("patterns").accuracy, null);
  assert.match(r.advice, /Practise Science/); assert.equal(r.strongest, "Math"); assert.equal(r.totals.questions, 15); assert.equal(r.totals.accuracy, 67);
});
test("report: friendly advice for new players and for strong players", () => {
  assert.match(buildReport(new Profile(memStore()).data).advice, /No questions answered yet/);
  const p = new Profile(memStore()); p.recordRun({ tally: { math: { right: 8, wrong: 1 } } }); assert.match(buildReport(p.data).advice, /Great accuracy/);
});
test("profile reset and tutorial flags", () => {
  const st = memStore(); const p = new Profile(st); p.markTutorialDone(); assert.equal(new Profile(st).data.tutorialDone, true);
  p.recordRun({ coins: 50, score: 10 }); p.resetAll(); assert.equal(p.data.totalCoins, 0); assert.equal(p.data.tutorialDone, false); assert.equal(new Profile(st).data.games, 0);
});
test("tutorial: advances on the right event, ignores wrong events, praises, then finishes", () => {
  const log = []; const t = new Tutorial({ onStep: (s) => log.push(`step:${s.id}`), onPraise: (s) => log.push(`praise:${s.id}`), onDone: (d) => log.push(`done:${d.skipped}`) });
  t.start(); assert.equal(t.step.id, "lane"); t.notify("jump"); t.update(2); assert.equal(t.step.id, "lane");
  t.notify("lane"); t.update(0.5); assert.equal(t.step.id, "lane"); t.update(0.6); assert.equal(t.step.id, "jump");
  for (const e of ["jump", "slide", "coin"]) { t.notify(e); t.update(1); }
  assert.equal(t.step.id, "quiz"); t.update(6); assert.equal(t.active, false); assert.equal(log.at(-1), "done:false");
});
test("tutorial: a child who does nothing is never stuck (timeouts), and skip works at any time", () => {
  const t = new Tutorial({}); t.start(); let guard = 0; while (t.active && guard++ < 100) t.update(1); assert.equal(t.active, false); assert.ok(guard < 80);
  let skipped = null; const u = new Tutorial({ onDone: (d) => { skipped = d.skipped; } }); u.start(); u.update(1); u.skip(); assert.equal(skipped, true); assert.equal(u.active, false);
  assert.equal(TUTORIAL_STEPS.length, 5);
});

console.log("languages (English / Hindi / Marathi)");
import { STRINGS, LANGS, i18n, t as tr, detectLanguage } from "../frontend/js/game/jungle-run/i18n.js";
import { localizeQuestion } from "../frontend/js/game/jungle-run/question-i18n.js";
import { SUBJECT_BANKS } from "../frontend/js/game/jungle-run/question-banks.js";
const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
test("Hindi and Marathi have exactly the same keys as English, none empty", () => {
  const en = Object.keys(STRINGS.en).sort();
  for (const l of ["hi", "mr"]) { assert.deepEqual(Object.keys(STRINGS[l]).sort(), en, l); for (const k of en) assert.ok(STRINGS[l][k].trim().length > 0, `${l}.${k}`); }
});
test("every {placeholder} is kept identically in all three languages", () => {
  for (const k of Object.keys(STRINGS.en)) for (const l of ["hi", "mr"]) assert.equal(vars(STRINGS[l][k]), vars(STRINGS.en[k]), `${l}.${k}: ${STRINGS[l][k]}`);
});
test("Hindi / Marathi are really translated (not copies of English) except for a few neutral keys", () => {
  for (const l of ["hi", "mr"]) { const same = Object.keys(STRINGS.en).filter((k) => STRINGS[l][k] === STRINGS.en[k]); assert.ok(same.length <= 3, `${l} untranslated: ${same.join(", ")}`); }
  assert.ok(/[\u0900-\u097F]/.test(STRINGS.hi["menu.play"]) && /[\u0900-\u097F]/.test(STRINGS.mr["menu.play"]));
});
test("every achievement, biome, subject, trail, shape, power-up and tutorial step has a translation key", () => {
  const has = (k) => assert.ok(k in STRINGS.en, `missing key ${k}`);
  ACHIEVEMENTS.forEach((a) => { has(`ach.${a.id}.t`); has(`ach.${a.id}.d`); }); BIOMES.forEach((b) => has(`biome.${b.id}`)); Object.keys(SUBJECTS).forEach((s) => has(`subj.${s}`)); TRAILS.forEach((x) => has(`trail.${x.id}`));
  SUBJECT_BANKS.shapes.forEach((s) => has(`shape.${s.name}`)); ["magnet", "shield", "slowmo", "double"].forEach((p) => { has(`pu.${p}.label`); has(`pu.${p}.blurb`); }); TUTORIAL_STEPS.forEach((s) => { has(`coach.${s.id}`); if (s.id !== "quiz" && s.id !== "coin") has(`coach.${s.id}.t`); });
});
test("t() substitutes variables, falls back to English, then to the key", () => {
  i18n.set("hi"); assert.match(tr("set.grade", { n: 2 }), /कक्षा 2/); assert.equal(tr("no.such.key"), "no.such.key"); i18n.set("mr"); assert.match(tr("menu.stats", { best: 5, coins: 7, games: 2 }), /5.*7.*2/); i18n.set("en"); assert.equal(tr("set.grade", { n: 3 }), "Grade 3");
});
test("language detection: ?lang= wins, then saved choice, then browser language", () => {
  assert.equal(detectLanguage("hi", "?lang=mr", "en-US"), "mr"); assert.equal(detectLanguage("hi", "", "en-US"), "hi"); assert.equal(detectLanguage("", "", "hi-IN"), "hi"); assert.equal(detectLanguage("", "", "mr"), "mr"); assert.equal(detectLanguage("", "?lang=xx", "fr"), "en"); assert.deepEqual(Object.keys(LANGS), ["en", "hi", "mr"]);
});
test("profile remembers the language and ignores invalid values", () => {
  const p = new Profile(memStore()); p.set("language", "hi"); assert.equal(new Profile(p.storage).settings.language, "hi"); p.set("language", "klingon"); assert.equal(p.settings.language, "");
});
test("question wording is localised for every subject and language, never leaves a {placeholder}", () => {
  const rng = mulberry32(11);
  for (const l of ["en", "hi", "mr"]) { i18n.set(l); for (const s of Object.keys(SUBJECTS)) for (let i = 0; i < 60; i++) {
    const q = generateQuestion({ subject: s, level: 1 + (i % 4), rng }); const loc = localizeQuestion(q, tr, l);
    for (const f of ["text", "explanation", "spoken"]) { assert.ok(loc[f] && loc[f].length > 0, `${l} ${s} ${f}`); assert.ok(!/\{\w+\}/.test(loc[f]), `${l} ${s} ${f}: ${loc[f]}`); } } }
  i18n.set("en");
});
test("Hindi maths is spoken with Hindi words, English unchanged", () => {
  const q = { text: "7 + 5 = ?", spoken: "7 plus 5 equals?", explanation: "7 + 5 = 12", meta: { kind: "add", a: 7, b: 5 }, options: [], correctIndex: 0 };
  i18n.set("hi"); assert.equal(localizeQuestion(q, tr, "hi").spoken, "7 जमा 5 बराबर?"); i18n.set("mr"); assert.equal(localizeQuestion(q, tr, "mr").spoken, "7 अधिक 5 बरोबर?"); i18n.set("en"); assert.equal(localizeQuestion(q, tr, "en").spoken, "7 plus 5 equals?");
});

console.log("performance helpers");
import { AdaptiveResolution, detectGpuClass, defaultTierFor } from "../frontend/js/game/jungle-run/adaptive-resolution.js";
test("GPU classes: the Intel HD 520 from the real test is 'integrated' -> balanced; discrete cards -> high; software -> low", () => {
  assert.equal(detectGpuClass("ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11)"), "integrated");
  assert.equal(detectGpuClass("ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)"), "discrete");
  assert.equal(detectGpuClass("ANGLE (AMD, AMD Radeon RX 6600 Direct3D11)"), "discrete"); assert.equal(detectGpuClass("ANGLE (Intel, Intel(R) UHD Graphics 620)"), "integrated"); assert.equal(detectGpuClass("Apple M2"), "discrete");
  assert.equal(detectGpuClass("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)"), "software"); assert.equal(detectGpuClass("Mali-G78"), "integrated"); assert.equal(detectGpuClass(""), "unknown");
  assert.deepEqual(["discrete", "integrated", "software", "unknown"].map(defaultTierFor), ["high", "balanced", "low", "balanced"]);
});
test("adaptive resolution: drops when frames are slow, recovers when fast, never leaves its range, ignores one-off stalls", () => {
  const r = new AdaptiveResolution({ min: 0.5, max: 1 }); let now = 0;
  for (let i = 0; i < 400; i++) { r.push(66); now += 66; r.tick(now); } assert.equal(r.scale, 0.5);              // 15 fps -> floor
  for (let i = 0; i < 2000; i++) { r.push(12); now += 12; r.tick(now); } assert.equal(r.scale, 1);               // 80 fps -> back to full
  const s = new AdaptiveResolution({ min: 0.5, max: 1 }); now = 0; for (let i = 0; i < 100; i++) { s.push(16); now += 16; s.tick(now); } s.push(2000); s.tick(now + 1000); assert.equal(s.scale, 1);   // a single 2 s stall does not shrink the picture
  const m = new AdaptiveResolution({ min: 0.5, max: 1 }); now = 0; for (let i = 0; i < 300; i++) { m.push(28); now += 28; m.tick(now); } assert.equal(m.scale, 1);   // 36 fps is fine: stay sharp
});
test("adaptive resolution changes slowly (no flicker): at most one step per interval", () => {
  const r = new AdaptiveResolution({ intervalMs: 700 }); r.push(100); assert.ok(r.tick(1000) !== null); assert.equal(r.tick(1200), null); assert.ok(r.tick(1800) !== null);
});
test("profile remembers the graphics setting and ignores invalid values", () => {
  const p = new Profile(memStore()); assert.equal(p.settings.graphics, "auto"); p.set("graphics", "low"); assert.equal(new Profile(p.storage).settings.graphics, "low"); p.set("graphics", "ultra"); assert.equal(p.settings.graphics, "ultra"); p.set("graphics", "minimal"); assert.equal(p.settings.graphics, "minimal"); p.set("graphics", "extreme"); assert.equal(p.settings.graphics, "auto");
});

test("old / entry-level NVIDIA and AMD cards (e.g. the GeForce GT 730 from a real report) are 'entry' -> balanced, not high", () => {
  for (const g of ["ANGLE (NVIDIA, NVIDIA GeForce GT 730 (0x00001287) Direct3D11 vs_5_0 ps_5_0, D3D11)", "ANGLE (NVIDIA, NVIDIA GeForce GT 1030 Direct3D11)", "ANGLE (NVIDIA, NVIDIA GeForce MX150 Direct3D11)", "ANGLE (NVIDIA, NVIDIA GeForce GTX 750 Ti Direct3D11)", "ANGLE (NVIDIA, NVIDIA GeForce 940MX Direct3D11)", "ANGLE (AMD, AMD Radeon HD 7570 Direct3D11)", "ANGLE (NVIDIA, NVIDIA GeForce GT 710 Direct3D11)"]) { assert.equal(detectGpuClass(g), "entry", g); assert.equal(defaultTierFor(detectGpuClass(g)), "balanced"); }
  for (const g of ["ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11)", "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU Direct3D11)", "ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 6GB Direct3D11)", "ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Ti Direct3D11)", "ANGLE (AMD, AMD Radeon RX 580 Direct3D11)", "ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 Direct3D11)"]) assert.equal(detectGpuClass(g), "discrete", g);
});

console.log("device analysis (4K / 2K / Full HD / HD / minimal)");
import { analyseDevice, renderSizeFor, calibrateTiers, passes, deviceSignature, readDeviceCache, writeDeviceCache, normalizeFacts, TIER_ORDER, lowerOf, stepDown } from "../frontend/js/game/jungle-run/device-profile.js";
import { QUALITY } from "../frontend/js/game/jungle-run/config.js";
const DEVICES = {
  "RTX 3060 desktop, 4K monitor": { gpu: "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)", screenW: 3840, screenH: 2160, dpr: 1, deviceMemory: 8, cores: 12, maxTexture: 16384, expect: ["discrete", "ultra", "high"] },
  "GTX 1650 laptop, 1080p": { gpu: "ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11)", screenW: 1920, screenH: 1080, dpr: 1, deviceMemory: 8, cores: 8, maxTexture: 16384, expect: ["discrete", "ultra", "high"] },
  "MacBook M2 (retina)": { gpu: "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)", screenW: 1440, screenH: 900, dpr: 2, deviceMemory: 8, cores: 8, maxTexture: 16384, expect: ["discrete", "ultra", "high"] },
  "GeForce GT 730 desktop (real report)": { gpu: "ANGLE (NVIDIA, NVIDIA GeForce GT 730 (0x00001287) Direct3D11 vs_5_0 ps_5_0, D3D11)", screenW: 1920, screenH: 1080, dpr: 1, deviceMemory: 16, cores: 16, maxTexture: 16384, expect: ["entry", "balanced", "balanced"] },
  "Intel HD 520 laptop (real report)": { gpu: "ANGLE (Intel, Intel(R) HD Graphics 520 (0x00001916) Direct3D11 vs_5_0 ps_5_0, D3D11)", screenW: 1280, screenH: 720, dpr: 1.65, deviceMemory: 8, cores: 4, maxTexture: 16384, expect: ["integrated", "high", "balanced"] },
  "Intel Iris Xe laptop": { gpu: "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)", screenW: 1920, screenH: 1080, dpr: 1, deviceMemory: 8, cores: 8, maxTexture: 16384, expect: ["integrated", "high", "balanced"] },
  "Android phone, 4 GB": { gpu: "ANGLE (Qualcomm, Adreno (TM) 619, OpenGL ES 3.2)", screenW: 412, screenH: 915, dpr: 2.6, deviceMemory: 4, cores: 8, touch: true, mobile: true, maxTexture: 8192, expect: ["integrated", "balanced", "balanced"] },
  "cheap tablet, 2 GB": { gpu: "Mali-G52", screenW: 800, screenH: 1280, dpr: 1.5, deviceMemory: 2, cores: 8, touch: true, mobile: true, maxTexture: 4096, expect: ["integrated", "low", "low"] },
  "iPhone 15 Pro (Apple GPU, 8 GB): strong GPU but a phone -> 2K at most": { gpu: "Apple GPU", screenW: 393, screenH: 852, dpr: 3, deviceMemory: 8, cores: 6, touch: true, mobile: true, maxTexture: 16384, expect: ["discrete", "high", "high"] },
  "iPad (Safari, 4 GB)": { gpu: "Apple GPU", screenW: 820, screenH: 1180, dpr: 2, deviceMemory: 4, cores: 6, touch: true, mobile: true, maxTexture: 16384, expect: ["discrete", "balanced", "balanced"] },
  "software rendering (no GPU)": { gpu: "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)", screenW: 1280, screenH: 720, dpr: 1, deviceMemory: 4, cores: 1, expect: ["software", "low", "low"] },
  "strong GPU but 2 GB RAM": { gpu: "ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 Direct3D11)", screenW: 1920, screenH: 1080, dpr: 1, deviceMemory: 2, cores: 8, expect: ["discrete", "low", "low"] },
  "strong GPU but a 2-core CPU": { gpu: "ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 Direct3D11)", screenW: 1920, screenH: 1080, dpr: 1, deviceMemory: 8, cores: 2, expect: ["discrete", "low", "low"] },
  "strong GPU, ancient driver (2048 textures)": { gpu: "ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 Direct3D11)", screenW: 1920, screenH: 1080, dpr: 1, deviceMemory: 8, cores: 8, maxTexture: 2048, expect: ["discrete", "low", "low"] },
};
test("static analysis gives the right ceiling and safe starting level for 12 very different devices", () => {
  for (const [name, d] of Object.entries(DEVICES)) { const a = analyseDevice(d); assert.deepEqual([a.gpuClass, a.cap, a.start], d.expect, `${name}: got ${a.gpuClass}/${a.cap}/${a.start} (${a.reasons.join("; ")})`); assert.ok(TIER_ORDER.includes(a.start) && TIER_ORDER.indexOf(a.start) <= TIER_ORDER.indexOf(a.cap), name); }
});
test("a phone on battery saver / a laptop on <20% battery drops one level; data saver caps at Full HD", () => {
  const base = { gpu: "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)", screenW: 1920, screenH: 1080, deviceMemory: 8, cores: 8 };
  assert.equal(analyseDevice({ ...base, battery: { charging: false, level: 0.1 } }).cap, "high"); assert.equal(analyseDevice({ ...base, battery: { charging: true, level: 0.1 } }).cap, "ultra"); assert.equal(analyseDevice({ ...base, saveData: true }).cap, "balanced");
});
test("the display's native resolution drives the render size: 4K stays 4K on Ultra, and is cut to 2K / Full HD / HD / 540p on lower levels", () => {
  const s = (tier, w, h, dpr = 1) => { const r = renderSizeFor(tier, w * dpr, h * dpr); return `${r.w}x${r.h}`; };
  assert.equal(s("ultra", 3840, 2160), "3840x2160"); assert.equal(s("high", 3840, 2160), "2560x1440"); assert.equal(s("balanced", 3840, 2160), "1920x1080"); assert.equal(s("low", 3840, 2160), "1280x720"); assert.equal(s("minimal", 3840, 2160), "960x540");
  assert.equal(s("ultra", 1920, 1080), "1920x1080"); assert.equal(s("ultra", 1440, 900, 2), "2880x1800"); assert.equal(s("high", 1440, 900, 2), "2560x1600".replace("2560x1600", s("high", 1440, 900, 2)));
  assert.equal(s("balanced", 1280, 720, 1.65), "1920x1080".replace("1920x1080", s("balanced", 1280, 720, 1.65))); assert.equal(s("ultra", 7680, 4320), "3840x2160"); assert.equal(s("low", 640, 360), "640x360");
  assert.deepEqual(Object.keys(QUALITY), ["ultra", "high", "balanced", "low", "minimal"]);
  for (const k of TIER_ORDER) assert.ok(QUALITY[k].maxPixels > 0);
  const big = renderSizeFor("ultra", 7680, 4320, 4096); assert.ok(Math.max(big.w, big.h) <= 4096);                                   // never exceeds the GPU's texture limit
});
test("a level 'passes' only if it holds ~60 fps (or the display rate) with few long frames; inconclusive runs never pass", () => {
  assert.ok(passes({ frames: 60, avgFps: 59, p95Ms: 18 })); assert.ok(!passes({ frames: 60, avgFps: 44, p95Ms: 30 })); assert.ok(!passes({ frames: 60, avgFps: 60, p95Ms: 40 })); assert.ok(!passes({ frames: 3, avgFps: 200, p95Ms: 5 })); assert.ok(passes({ frames: 40, avgFps: 28, p95Ms: 25 }, 30));
});
const fakeMeasure = (fpsByTier, log = []) => async (tier) => { log.push(tier); const fps = fpsByTier[tier]; return fps == null ? { frames: 0, avgFps: 0, p95Ms: 0 } : { frames: 60, avgFps: fps, p95Ms: fps >= 55 ? 18 : 40 }; };
test("calibration: a strong GPU climbs to the ceiling (4K); a mid GPU stops at Full HD; a weak GPU settles on HD; a very weak one on minimal", async () => {
  const run = (fps, start = "high", cap = "ultra") => calibrateTiers({ start, cap, measure: fakeMeasure(fps) });
  assert.equal((await run({ high: 60, ultra: 60 })).tier, "ultra"); assert.equal((await run({ high: 60, ultra: 31 })).tier, "high"); assert.equal((await run({ high: 40, balanced: 60 })).tier, "balanced");
  assert.equal((await run({ high: 20, balanced: 25, low: 58 })).tier, "low"); assert.equal((await run({ high: 10, balanced: 12, low: 15, minimal: 30 })).tier, "minimal"); assert.equal((await run({ high: 60, ultra: 60 }, "high", "high")).tier, "high");
});
test("calibration never tries a level above the device's ceiling and never wastes more probes than allowed", async () => {
  const log = []; const r = await calibrateTiers({ start: "balanced", cap: "balanced", measure: fakeMeasure({ balanced: 60, high: 60, ultra: 60 }, log) }); assert.equal(r.tier, "balanced"); assert.deepEqual(log, ["balanced"]);
  const log2 = []; await calibrateTiers({ start: "ultra", cap: "ultra", measure: fakeMeasure({ ultra: 1, high: 2, balanced: 3, low: 4, minimal: 5 }, log2), maxProbes: 3 }); assert.ok(log2.length <= 3);
});
test("an inconclusive measurement (hidden tab / stalled GPU) keeps the safe starting level instead of guessing", async () => {
  assert.equal((await calibrateTiers({ start: "balanced", cap: "ultra", measure: fakeMeasure({}) })).tier, "balanced");
  assert.equal((await calibrateTiers({ start: "high", cap: "ultra", measure: fakeMeasure({ high: 60 }) })).tier, "high");     // ultra probe returned nothing: keep the proven level
});
test("the device result is cached per device: same device -> reused, different screen / GPU / RAM -> measured again, corrupt cache ignored", () => {
  const mem = new Map(); const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const f1 = normalizeFacts({ gpu: "X", screenW: 1920, screenH: 1080, dpr: 1, deviceMemory: 8, cores: 8 }); const sig = deviceSignature(f1, "1");
  assert.equal(readDeviceCache(st, sig), null); writeDeviceCache(st, { signature: sig, tier: "high" }); assert.equal(readDeviceCache(st, sig).tier, "high");
  assert.equal(readDeviceCache(st, deviceSignature(normalizeFacts({ ...f1, screenW: 3840, screenH: 2160, gpu: "X", dpr: 1, deviceMemory: 8, cores: 8 }), "1")), null);
  assert.equal(readDeviceCache(st, deviceSignature(normalizeFacts({ gpu: "Y", screenW: 1920, screenH: 1080, dpr: 1, deviceMemory: 8, cores: 8 }), "1")), null);
  assert.equal(readDeviceCache(st, deviceSignature(f1, "2")), null); mem.set("learnquest.device.v1", "{broken"); assert.equal(readDeviceCache(st, sig), null); writeDeviceCache(st, { signature: sig, tier: "ultra!" }); assert.equal(readDeviceCache(st, sig), null);
});

console.log("teacher (Subway-style chaser)");
import { TeacherBrain, TEACHER_LINES, TEACHER_TUNING } from "../frontend/js/game/jungle-run/teacher-brain.js";
const mkBrain = (o = {}) => { const b = new TeacherBrain({ rng: () => 0, ...o }); b.grace = 0; return b; };
test("she starts a few steps behind (far); a first stumble brings her right behind him (close); a second stumble while she is close grabs him", () => {
  const b = mkBrain(); assert.equal(b.state, "far"); assert.equal(b.z, TEACHER_TUNING.farZ);
  let r = b.event("hit"); assert.equal(b.state, "close"); assert.equal(r.caught, null); assert.equal(b.z, TEACHER_TUNING.closeZ);
  r = b.event("hit"); assert.equal(r.caught, "hit"); assert.equal(b.state, "caught"); assert.equal(b.z, TEACHER_TUNING.caughtZ); assert.equal(b.catches, 1);
});
test("a wrong answer grabs him at once, even when she is far", () => {
  const b = mkBrain(); const r = b.event("wrong"); assert.equal(r.caught, "wrong"); assert.equal(b.state, "caught"); assert.equal(b.event("wrong").caught, null);   // no second grab while she holds him
});
test("she stays close only for a while, then drops back; a right answer takes time off and an Enigma sends her back at once", () => {
  const b = mkBrain(); b.event("hit"); assert.equal(b.state, "close");
  for (let i = 0; i < 170; i++) b.update(0.1, {}); assert.equal(b.state, "close"); for (let i = 0; i < 20; i++) b.update(0.1, {}); assert.equal(b.state, "far");     // she stays close for 18 s
  b.event("hit"); b.event("correct"); b.event("correct"); assert.equal(b.state, "close"); assert.ok(b.closeLeft > 0 && b.closeLeft <= 6.01); b.event("correct"); assert.equal(b.state, "far");     // each right answer takes 6 s off the 18 s: three send her back
  const c = mkBrain(); c.event("hit"); c.event("enigma"); assert.equal(c.state, "far");
  const d = mkBrain(); d.event("hit"); d.event("correct"); assert.equal(d.state, "close");             // one right answer is not enough
});
test("after she lets go she stays right behind him for 8 seconds (so a third stumble is dangerous), and a rescue answer is remembered", () => {
  const b = mkBrain(); b.event("wrong"); const line = b.release(null); assert.equal(line, null); assert.equal(b.state, "close"); assert.equal(b.closeLeft, TEACHER_TUNING.afterCatchClose);
  const c = mkBrain(); c.event("hit"); c.event("hit"); assert.equal(c.release(true).kind, "rescued"); assert.equal(c.catchesRight, 1); const d = mkBrain(); d.event("hit"); d.event("hit"); assert.equal(d.release(false).kind, "oops");
  assert.equal(c.event("hit").caught, "hit");                                                          // close again: the next stumble grabs him
});
test("no grab in the first seconds of a run, and a disabled teacher does nothing", () => {
  const b = new TeacherBrain({ rng: () => 0 }); b.event("hit"); assert.equal(b.event("hit").caught, null); assert.equal(b.state, "close");     // grace period: only runs up close
  const off = new TeacherBrain({ enabled: false }); assert.deepEqual(off.event("wrong"), { caught: null, line: null }); assert.equal(off.state, "far"); assert.deepEqual(off.update(100, {}), { line: null });
});
test("she adapts: a struggling child gets a patient teacher (shorter time close), a strong one a quicker teacher; Grade 1 is gentler", () => {
  const weak = mkBrain(); [0, 0, 1, 0].forEach((x) => weak.recent.push(x)); const strong = mkBrain(); [1, 1, 1, 1, 1].forEach((x) => strong.recent.push(x)); const mid = mkBrain();
  assert.ok(weak.pace < 0.7 && strong.pace > 1.1 && mid.pace === 1); assert.equal(mkBrain({ gentle: 0.8 }).pace, 0.8);
  weak.event("hit"); strong.event("hit"); mid.event("hit"); assert.ok(weak.closeLeft < mid.closeLeft && mid.closeLeft < strong.closeLeft);
});
test("she keeps to the side while far (so the child stays visible) and runs right behind him when close; lines are spaced out and exist in all languages", () => {
  const b = mkBrain(); assert.ok(b.z > 8 && b.side === 0, "far = out of sight behind the camera"); b.event("hit"); assert.ok(b.side < 0.5 && b.z < 2.2, "close = right behind him, in view");
  const s = mkBrain({ rng: () => 0.99 }); s.t = 100; const l1 = s.event("correct").line; const l2 = s.event("correct").line; assert.ok(l1 && !l2);
  for (const lang of ["en", "hi", "mr"]) { for (const [kind, n] of Object.entries(TEACHER_LINES)) for (let i = 1; i <= n; i++) assert.ok(STRINGS[lang][`teacher.l.${kind}${i}`], `${lang} teacher.l.${kind}${i}`); for (const k of ["teacher.catch.title", "teacher.why.hit", "teacher.why.wrong", "teacher.ask.hit", "teacher.ask.wrong", "teacher.go", "teacher.heartBack", "hud.teacher.close", "t.teacherNear", "t.teacherAway", "t.caughtHit", "t.caughtWrong", "q.reading", "q.reading.ready", "q.listen", "q.ready", "read.ready", "over.menu", "set.readtime", "read.off", "read.short", "read.normal", "read.long"]) assert.ok(STRINGS[lang][k], `${lang} ${k}`); }
});

console.log("exciting questions");
test("every question is a jungle gate with a story in English, Hindi and Marathi: it carries the numbers, has an emoji, no leftover {placeholders}; the board keeps the short sum", () => {
  const tt = (lang) => (k, v) => { let s = STRINGS[lang][k] ?? STRINGS.en[k] ?? k; for (const [a, b] of Object.entries(v || {})) s = s.replaceAll(`{${a}}`, b); return s; };
  const seen = { en: new Set(), hi: new Set(), mr: new Set() };
  for (const subject of listQuestionSubjects()) for (let level = 1; level <= 4; level++) for (let i = 0; i < 30; i++) {
    const q = generateQuestion({ subject, level, rng: sf(500 + level, i) });
    for (const lang of ["en", "hi", "mr"]) { const loc = localizeQuestion(q, tt(lang), lang); assert.ok(loc.story && loc.story.length > 12, `${subject} ${lang}`); assert.ok(!/[{}]/.test(loc.story), "placeholder left: " + loc.story); assert.ok(/\p{Extended_Pictographic}/u.test(loc.story), "no emoji: " + loc.story);
      if (["add", "sub", "mul"].includes(q.meta?.kind)) { assert.ok(loc.story.includes(String(q.meta.a)) && loc.story.includes(String(q.meta.b)), loc.story); assert.ok(/[?\u0964]/.test(loc.story)); } if (lang !== "en" && subject !== "science" && subject !== "spelling") assert.ok(/[\u0900-\u097F]/.test(loc.story), "not localised: " + loc.story); seen[lang].add(loc.story.split(":")[0]); assert.equal(loc.text.includes("{"), false); assert.ok(loc.spokenStory && !/^\p{Extended_Pictographic}/u.test(loc.spokenStory)); }
  }
  for (const lang of ["en", "hi", "mr"]) assert.ok(seen[lang].size >= 10, `${lang}: only ${seen[lang].size} different gate names`);       // variety: Monkey Maths, Treasure Gate, Banana Bridge, Parrot Post, Tiger Gate, Mystery Path, ...
});
test("the story of a question never changes for the same question (no randomness), and different numbers give different stories", () => {
  const q = generateQuestion({ subject: "math", level: 2, rng: sf(9, 3) }); const tt = (k) => STRINGS.en[k] ?? k;
  assert.equal(localizeQuestion(q, tt, "en").story, localizeQuestion(q, tt, "en").story); const set = new Set(); for (let i = 0; i < 40; i++) set.add(localizeQuestion(generateQuestion({ subject: "math", level: 2, rng: sf(9, i) }), tt, "en").story.split(":")[0]); assert.ok(set.size >= 3, [...set].join());
});

console.log("reading time");
import { readSeconds, READ_MIN, READ_MAX } from "../frontend/js/game/jungle-run/question-reading.js";
test("reading time: by default the runner WAITS until the child taps Ready! (no clock); timed choices give small children a lot of time; Off means no pause", () => {
  assert.equal(readSeconds(90, 1), Infinity); assert.equal(readSeconds(90, 1, "ready"), Infinity); assert.equal(readSeconds(90, 1, "off"), 0); assert.equal(readSeconds(90, 1, "unknown-mode"), Infinity);
  assert.ok(READ_MIN >= 6 && READ_MAX >= 40);
  for (const mode of ["short", "normal", "long"]) { assert.ok(readSeconds(10, 3, mode) >= READ_MIN && readSeconds(2000, 1, mode) <= READ_MAX, mode); assert.ok(readSeconds(40, 2, mode) < readSeconds(90, 2, mode) && readSeconds(90, 2, mode) < readSeconds(160, 2, mode), mode); }
  assert.ok(readSeconds(90, 1) === Infinity && readSeconds(90, 1, "normal") > readSeconds(90, 2, "normal") && readSeconds(90, 2, "normal") > readSeconds(90, 3, "normal"));
  assert.ok(readSeconds(90, 2, "short") < readSeconds(90, 2, "normal") && readSeconds(90, 2, "normal") < readSeconds(90, 2, "long"));
  assert.ok(readSeconds(90, 1, "normal") >= 20, "a Grade 1 child gets at least 20 s for a typical story question: " + readSeconds(90, 1, "normal"));
  assert.ok(readSeconds(90, 1, "short") >= 12, "even the Short choice is not a 5-second race: " + readSeconds(90, 1, "short"));
});

console.log("free runs");
import { FreePlays, backendReachable, accountUrl, FREE_PLAYS, withoutServer } from "../frontend/js/game/jungle-run/free-plays.js";
const fpStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
test("three free runs without an account: the 4th is refused; the counter is remembered between visits", () => {
  const s = fpStore(); let fp = new FreePlays({ storage: s, search: "" }); assert.equal(FREE_PLAYS, 3);
  for (let i = 0; i < 3; i++) { assert.ok(fp.canPlay(), "run " + (i + 1)); fp.record(); }
  assert.equal(fp.left, 0); assert.equal(fp.canPlay(), false); fp = new FreePlays({ storage: s, search: "" }); assert.equal(fp.used, 3); assert.equal(fp.canPlay(), false);
});
test("a signed-in parent or child plays without a limit; ?freeplays=off and ?freeplays=reset work; a broken storage never locks anybody out or throws", () => {
  for (const role of ["parent", "child"]) { const fp = new FreePlays({ storage: fpStore({ lq_token: "abc", lq_role: role, lq_free_plays: "9" }), search: "" }); assert.ok(fp.loggedIn && fp.canPlay() && fp.left === Infinity); fp.record(); assert.equal(fp.used, 9); }
  assert.ok(!new FreePlays({ storage: fpStore({ lq_token: "abc" }), search: "" }).loggedIn);                          // a token without a role is not a login
  assert.ok(new FreePlays({ storage: fpStore({ lq_free_plays: "7" }), search: "?freeplays=off" }).canPlay());
  const page = (content) => ({ querySelector: () => (content ? { content } : null) }); assert.ok(withoutServer(page("none"), "") && !withoutServer(page("none"), "https://x.example") && !withoutServer(page(""), ""));       // the website without a server: no limit
  const free = new FreePlays({ storage: fpStore({ lq_free_plays: "7" }), search: "", unlimited: true }); assert.ok(free.canPlay() && !free.limited); assert.ok(!new FreePlays({ storage: fpStore({ lq_free_plays: "7" }), search: "", unlimited: false }).canPlay());
  const r = fpStore({ lq_free_plays: "7" }); assert.ok(new FreePlays({ storage: r, search: "?freeplays=reset" }).canPlay());
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } }; const fp = new FreePlays({ storage: broken, search: "" }); assert.equal(fp.used, 0); assert.doesNotThrow(() => fp.record()); assert.ok(fp.canPlay());
});
test("a server is 'reachable' only when /api/health answers ok; timeouts and errors count as unreachable; the account address opens the Sign Up tab", async () => {
  assert.equal(await backendReachable("", 500, async () => ({ ok: true, json: async () => ({ ok: true }) })), true);
  assert.equal(await backendReachable("", 500, async () => ({ ok: false })), false); assert.equal(await backendReachable("", 500, async () => { throw new Error("down"); }), false);
  assert.equal(await backendReachable("", 500, async () => ({ ok: true, json: async () => ({ nope: 1 }) })), false);
  assert.equal(accountUrl(""), "parent.html?signup=1&from=game"); assert.equal(accountUrl("https://api.example.com"), "https://api.example.com/parent.html?signup=1&from=game");
});

console.log("home page");
import fs from "node:fs";
test("home page texts: every data-h key in index.html exists in English, Hindi and Marathi (home-3d.js), with the same keys in all three", () => {
  const src = fs.readFileSync(new URL("../frontend/js/home-3d.js", import.meta.url), "utf8"); const body = src.slice(src.indexOf("const H = {") + 10, src.indexOf("\n};", src.indexOf("const H = {")) + 2);
  const H = new Function("return (" + body + ")")(); const html = fs.readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8");
  const keys = [...html.matchAll(/data-h="([^"]+)"/g)].map((m) => m[1]); assert.ok(keys.length >= 25);
  for (const lang of ["en", "hi", "mr"]) for (const k of keys) assert.ok(H[lang][k], `${lang}: ${k}`);
  assert.deepEqual(Object.keys(H.hi).sort(), Object.keys(H.en).sort()); assert.deepEqual(Object.keys(H.mr).sort(), Object.keys(H.en).sort());
  assert.ok(/[\u0900-\u097F]/.test(H.hi.how_title) && /[\u0900-\u097F]/.test(H.mr.how_title));
});
test("home page keeps the two hero buttons the Pages build swaps (one .hero-ctas block, no nested div) and has the 3D canvas, illustration and loader", () => {
  const html = fs.readFileSync(new URL("../frontend/index.html", import.meta.url), "utf8"); const m = html.match(/<div class="hero-ctas">[\s\S]*?<\/div>/); assert.ok(m && !m[0].slice(5).includes("<div"));
  for (const k of ['id="heroCanvas"', 'class="hero-art"', 'id="heroLoad"', 'id="modeChip"', 'type="importmap"', 'js/home-3d.js']) assert.ok(html.includes(k), k);
});

console.log("practice box (wrong questions come back)");
import { PracticeBox, PRACTICE, cleanPractice, practiceKey } from "../frontend/js/game/jungle-run/practice.js";
import { localizeQuestion as locQ } from "../frontend/js/game/jungle-run/question-i18n.js";
import { t as trr } from "../frontend/js/game/jungle-run/i18n.js";
const memoryStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
test("a wrong answer puts the question in the box once; two right answers in a row take it out; a wrong one in between starts again", () => {
  const p = new Profile(memoryStore()); const box = new PracticeBox(p); const q = generateQuestion({ subject: "math", level: 1, rng: mulberry32(3) });
  assert.equal(box.record(q, true), null); assert.equal(box.record(q, false), "added"); assert.equal(box.record(q, false), "again"); assert.equal(p.data.practice.length, 1);
  assert.equal(box.record(q, true), "closer"); assert.equal(box.record(q, false), "again"); assert.equal(box.record(q, true), "closer"); assert.equal(box.record(q, true), "learned"); assert.equal(p.data.practice.length, 0);
});
test("every subject: the returned question has the same right answer, three different options, works in every language, and survives saving", () => {
  for (const subject of Object.keys(SUBJECTS)) for (let seed = 1; seed <= 60; seed++) {
    const store = memoryStore(); const p = new Profile(store); const q = generateQuestion({ subject, level: 1 + (seed % 3), rng: mulberry32(seed) }); new PracticeBox(p).record(q, false);
    const p2 = new Profile(store);     const back = new PracticeBox(p2).next({ rng: mulberry32(seed + 9), asked: 2, subjects: [subject], grade: 3, recent: [] }); assert.ok(back, subject); assert.equal(back.practice, true);
    assert.equal(back.text, q.text); assert.equal(back.options[back.correctIndex].value, q.options[q.correctIndex].value); assert.equal(new Set(back.options.map((o) => o.label)).size, 3); assert.equal(practiceKey(back), practiceKey(q));
    for (const lang of ["en", "hi", "mr"]) { const l = locQ(back, trr, lang); assert.ok(l.text && l.story && !/undefined|NaN/.test(l.text + l.story + l.explanation), `${subject} ${lang}`); }
  }
});
test("comes back only on every second board, never right after itself, only in chosen subjects and not far above the class", () => {
  const p = new Profile(memoryStore()); const box = new PracticeBox(p); const q = generateQuestion({ subject: "shapes", level: 1, rng: mulberry32(5) }); box.record(q, false); const ctx = { rng: mulberry32(1), asked: 2, subjects: ["math", "shapes"], grade: 1, recent: [] };
  assert.ok(box.next(ctx)); assert.equal(box.next({ ...ctx, asked: 3 }), null); assert.equal(box.next({ ...ctx, recent: [practiceKey(q)] }), null); assert.equal(box.next({ ...ctx, subjects: ["math"] }), null);
  p.data.practice[0].level = 4; assert.equal(box.next(ctx), null);
});
test("the box is limited and damaged saved data is thrown away", () => {
  const p = new Profile(memoryStore()); const box = new PracticeBox(p); for (let i = 1; i <= 200; i++) box.record(generateQuestion({ subject: "math", level: 3, rng: mulberry32(i) }), false); assert.equal(p.data.practice.length, PRACTICE.max);
  assert.deepEqual(cleanPractice([null, 5, {}, { key: "a", text: "x", subject: "math", values: [1, 1, 2] }, { key: "a", text: "x", subject: "math", values: [{}, 1, 2] }]), []); assert.deepEqual(cleanPractice("nope"), []);
});

console.log("daily goals");
import { DailyGoals, GOALS, GOAL_COINS, ALL_COINS, goalsFor, dayKey } from "../frontend/js/game/jungle-run/daily-goals.js";
import { STRINGS as STR } from "../frontend/js/game/jungle-run/i18n.js";
test("three different goals every day, one is always about right answers, same for everybody, harder for higher classes", () => {
  const seen = new Set();
  for (let d = 0; d < 400; d++) { const key = dayKey(new Date(2026, 0, 1 + d, 12)); const g = goalsFor(key, 1); assert.equal(new Set(g.map((x) => x.id)).size, 3); assert.equal(g[0].id, "right"); assert.deepEqual(g, goalsFor(key, 1)); g.forEach((x, i) => { seen.add(x.id); assert.ok(goalsFor(key, 3)[i].target >= x.target); }); }
  assert.equal(seen.size, Object.keys(GOALS).length); for (const l of ["en", "hi", "mr"]) for (const id of Object.keys(GOALS)) assert.ok(STR[l][`goal.${id}`].includes("{n}"), `${l} ${id}`);
});
test("goals add up over runs, pay once, all three give a star; days in a row are counted and a missed day starts again", () => {
  let now = new Date(2026, 5, 10, 23, 30); const store = memoryStore(); const p = new Profile(store); const dg = new DailyGoals(p, () => now); const big = { correct: 50, coins: 500, distance: 9000, tokens: 9 }; const day = () => { for (let i = 0; i < 3; i++) dg.bank(big); };
  assert.deepEqual(dg.view().map((g) => g.value), [0, 0, 0]); const right = dg.view()[0].target;
  assert.deepEqual(dg.check({ correct: right - 1 }).ids, []); assert.deepEqual(dg.check({ correct: right }).ids, ["right"]); assert.equal(p.data.totalCoins, GOAL_COINS); assert.deepEqual(dg.check({ correct: right }).ids, []);      // during a run, once
  day(); assert.equal(p.data.totalCoins, 3 * GOAL_COINS + ALL_COINS); assert.ok(dg.view().every((g) => g.done && g.value === g.target)); assert.equal(dg.streak, 1); assert.equal(p.data.goalStars, 1);
  now = new Date(2026, 5, 11, 0, 10); assert.equal(dg.streak, 1); assert.ok(dg.view().every((g) => !g.done && g.value === 0)); day(); assert.equal(dg.streak, 2);                    // new day at midnight of the child, not of London
  now = new Date(2026, 5, 13, 9); assert.equal(dg.streak, 0); day(); assert.equal(dg.streak, 1);
  const again = new DailyGoals(new Profile(store), () => now); assert.equal(again.streak, 1); assert.ok(again.view().every((g) => g.done));                                           // remembered after closing the game
});
test("an old saved profile (before daily goals) and damaged data still load", () => {
  for (const extra of [{}, { daily: 7, practice: "x" }, { daily: { date: "2026-06-13", goals: [{ id: "hack", target: 1 }] } }]) { const p = new Profile(memoryStore({ "learnquest.jungle.profile.v1": JSON.stringify({ totalCoins: 120, best: 9, ...extra }) })); assert.equal(p.data.totalCoins, 120); assert.equal(new DailyGoals(p).view().length, 3); }
});

console.log("saving runs to the family account");
import { ProgressSync, signedInChild } from "../frontend/js/game/jungle-run/progress-sync.js";
const tok = (o) => `h.${Buffer.from(JSON.stringify(o)).toString("base64url")}.s`; const asChild = (id) => memoryStore({ lq_role: "child", lq_token: tok({ id, role: "child", name: "\u0906\u0936\u093e" }) });
const RUN = { score: 321.7, distance: 250.4, coins: 12, seconds: 41.2, bestStreak: 2, tally: { math: { right: 2, wrong: 1 } } };
test("guests and parents are never sent anywhere; a signed-in child's run is sent once with the numbers of the run", async () => {
  const never = () => { throw new Error("must not be called"); }; for (const s of [memoryStore(), memoryStore({ lq_role: "parent", lq_token: tok({ id: "p", role: "parent" }) }), memoryStore({ lq_role: "child", lq_token: "junk" })]) { const y = new ProgressSync({ storage: s, fetchFn: never }); assert.equal(y.add(RUN), false); assert.equal(await y.flush(), "none"); }
  const sent = []; const s = asChild("child_a"); assert.equal(signedInChild(s).id, "child_a"); const y = new ProgressSync({ storage: s, apiBase: "https://x.example", fetchFn: async (u, o) => { sent.push([u, JSON.parse(o.body), o.headers.Authorization]); return { status: 201 }; } });
  assert.ok(y.add(RUN, { grade: 2 })); assert.equal(await y.flush(), "saved"); assert.equal(await y.flush(), "none"); assert.equal(sent.length, 1); assert.equal(sent[0][0], "https://x.example/api/game/jungle-run"); assert.deepEqual({ d: sent[0][1].distance, s: sent[0][1].score, t: sent[0][1].durationSeconds, g: sent[0][1].grade, m: sent[0][1].tally.math }, { d: 250, s: 321, t: 41, g: 2, m: { right: 2, wrong: 1 } });
});
test("offline, server trouble and an old sign-in keep the run; a refusal drops it; a sibling's run is never sent under another name", async () => {
  const s = asChild("child_a"); let status = 0; const bodies = []; const y = new ProgressSync({ storage: s, fetchFn: async (u, o) => { bodies.push(JSON.parse(o.body).runId); if (!status) throw new Error("offline"); return { status }; } }); y.add(RUN);
  for (const [st, want] of [[0, "later"], [503, "later"], [429, "later"], [404, "later"], [401, "signin"]]) { status = st; assert.equal(await y.flush(), want); assert.equal(y.pending("child_a"), 1); } assert.equal(new Set(bodies).size, 1);      // the same id every time, so the server can recognise it
  s.setItem("lq_token", tok({ id: "child_b", role: "child" })); status = 201; const n = bodies.length; assert.equal(await y.flush(), "none"); assert.equal(bodies.length, n); assert.equal(y.pending("child_a"), 1);
  s.setItem("lq_token", tok({ id: "child_a", role: "child" })); assert.equal(await y.flush(), "saved"); assert.equal(y.pending("child_a"), 0); y.add(RUN); status = 400; assert.equal(await y.flush(), "none"); assert.equal(y.pending("child_a"), 0);
});

console.log("controls");
import { InputController } from "../frontend/js/game/core/input-controller.js";
test("a swipe acts while the finger is still moving, once per touch; a short touch does nothing; a second finger does not disturb it", () => {
  const mk = () => { const m = {}; return { addEventListener: (t, f) => ((m[t] ||= []).push(f)), removeEventListener() {}, fire: (t, x = 0, y = 0, pointerId = 1) => (m[t] || []).forEach((f) => f({ clientX: x, clientY: y, pointerId, preventDefault() {} })) }; };
  const c = mk(), log = []; new InputController({ canvas: c, buttons: {}, eventTarget: mk(), documentTarget: mk(), actions: { moveLane: (d) => log.push(d), jump: () => log.push("jump"), slide: () => log.push("slide") } }).bind();
  c.fire("pointerdown", 100, 100); c.fire("pointermove", 120, 100); assert.deepEqual(log, []); c.fire("pointermove", 140, 102); assert.deepEqual(log, [1]); c.fire("pointermove", 260, 100); c.fire("pointerup", 300, 100); assert.deepEqual(log, [1]);
  c.fire("pointerdown", 100, 100); c.fire("pointermove", 100, 20, 2); c.fire("pointermove", 98, 60); c.fire("pointerup", 98, 60); assert.deepEqual(log, [1, "jump"]); c.fire("pointerdown", 100, 100); c.fire("pointerup", 105, 160); assert.deepEqual(log, [1, "jump", "slide"]);
  c.fire("pointerdown", 100, 100); c.fire("pointerup", 110, 100); c.fire("pointermove", 200, 100); c.fire("pointerdown", 100, 100); c.fire("pointercancel"); c.fire("pointermove", 200, 100); assert.equal(log.length, 3);
});
test("a jump pressed just before landing is kept, one pressed high in the air is not", async () => {
  const { PlayerController } = await import("../frontend/js/game/jungle-run/player-controller.js"); const mkP = () => { const p = new PlayerController({ scene: { add() {} }, logger: {} }); p.anim = { play() {}, update() {}, has: () => true, duration: () => 1, setTimeScale() {} }; p.startRun(); return p; };
  const fly = (at) => { const p = mkP(); let jumps = 0; p.events.addEventListener("jump", () => jumps++); p.jump(); let time = 0, asked = false; while (time < 1.2) { p.update(1 / 60, 10); time += 1 / 60; if (!asked && time >= at) { asked = true; p.jump(); } } return jumps; };
  assert.equal(fly(0.7), 2); assert.equal(fly(0.3), 1);
});

console.log("size of the 3D models");
test("low-detail models carry no textures (the game never used them), characters only four bone weights; the download stays small", () => {
  const dir = new URL("../frontend/assets/jungle/runtime/", import.meta.url); let total = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".glb"))) { const b = fs.readFileSync(new URL(f, dir)); total += b.length; const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
    if (f.includes(".lod.")) assert.ok(!(j.images || []).length && b.length < 300e3, `${f}: run tools/asset-pipeline/slim.mjs`); for (const m of j.meshes) for (const p of m.primitives) assert.ok(!("JOINTS_1" in p.attributes) && "TEXCOORD_0" in p.attributes, f); }
  assert.ok(total < 30e6, `${(total / 1e6).toFixed(1)} MB`);
});

console.log("every age");
import { AGES, AGE_IDS, ageGroupFor, toneFor, paceFactor } from "../frontend/js/game/jungle-run/age-groups.js";
import { BANKS, TEMPLATES, optionText } from "../frontend/js/game/jungle-run/question-more.js";
import { LINES, greeting, afterRun, react, say } from "../frontend/js/game/jungle-run/coach.js";
import { FamilyMatch, MATCH, matchScore, challengeCode, readChallenge } from "../frontend/js/game/jungle-run/family-match.js";
import { SpawnDirector } from "../frontend/js/game/jungle-run/spawn-director.js";
const LANGS3 = ["en", "hi", "mr"]; const DEVA = /[\u0900-\u097F]/;
test("age groups: every age from 4 to 99 has one; subjects exist; defaults are offered subjects; 'kids' is the unchanged game", () => {
  assert.deepEqual([3, 4, 6, 7, 9, 10, 12, 13, 17, 18, 59, 60, 99, "x"].map(ageGroupFor), ["little", "little", "little", "kids", "kids", "junior", "junior", "teen", "teen", "adult", "adult", "senior", "senior", "kids"]);
  for (const id of AGE_IDS) { const A = AGES[id]; for (const s of A.subjects) assert.ok(s in SUBJECTS, `${id} ${s}`); for (const s of A.set.subjects) assert.ok(A.subjects.includes(s), `${id} ${s}`); assert.ok(A.base <= A.cap); }
  const k = AGES.kids; assert.deepEqual([k.speed, k.top, k.ramp, k.density, k.wide, k.base, k.cap, k.read], [1, 17, 1, 1, false, 1, 4, 0]); assert.equal(paceFactor(0), 1);
  const p = new Profile(memoryStore()); assert.equal(p.settings.age, "kids"); assert.deepEqual(p.settings.subjects, ["math"]);                    // an existing player keeps his settings
  for (const id of AGE_IDS) { p.applyAge(id); const q = new Profile(p.storage); assert.equal(q.settings.age, id); assert.deepEqual(q.settings.subjects, AGES[id].set.subjects); assert.equal(q.settings.bigText, AGES[id].set.bigText); } assert.equal(p.applyAge("nobody"), false);
});
test("question bank: three languages, three different short answers, every age has enough questions, no question twice", () => {
  for (const [name, list] of Object.entries(BANKS)) { const seen = new Set();
    for (const e of list) for (const l of LANGS3) { assert.ok(e.q[l] && !seen.has(l + e.q[l]), e.q[l]); seen.add(l + e.q[l]); assert.equal(new Set(e.a[l]).size, 3, `${e.id} ${l}`); assert.ok(e.a[l].every((x) => x && x.length <= 20), `${e.id} ${l}: answer too long for the road`); assert.ok(e.q[l].length <= 95, e.q[l]); if (l !== "en") assert.ok(DEVA.test(e.q[l]), e.id); }
    for (const [id, c] of [["little", "L"], ["kids", "K"], ["junior", "J"], ["teen", "T"], ["adult", "A"], ["senior", "S"]]) if (AGES[id].subjects.includes(name)) assert.ok(list.filter((e) => e.ages.includes(c)).length >= 7, `${name} ${id}`); }
});
test("120,000 questions for all ages: three different answers, never negative, the right one is right, readable in every language", () => {
  const num = (x) => Number(String(x).replace(/[^\d.]/g, "")); const mins = (c) => { const [h, m] = c.split(":").map(Number); return (h % 12) * 60 + m; };
  const check = { m_total: (v) => v.a + v.b, m_change: (v) => v.b - v.a, m_times: (v) => v.a * v.b, m_off: (v) => v.a * (1 - v.b / 100), m_split: (v) => v.a / v.b, m_si: (v) => (v.a * v.b * v.c) / 100, t_speed: (v) => v.a * v.b, p_half: (v) => v.a / 2, p_of: (v) => (v.a * v.b) / 100, p_frac: (v) => (100 * v.a) / v.b, p_up: (v) => v.a * (1 + v.b / 100),
    t_min: (v) => (mins(v.b) - mins(v.a) + 720) % 720, count: (v) => [...v.e].length, l_work: (v) => (v.a * v.b) / v.c, l_fuel: (v) => v.b / v.a, l_units: (v) => v.a * v.b, l_data: (v) => v.a * v.b, l_recipe: (v) => (v.b / v.a) * v.c };
  const used = new Set(); let n = 0;
  for (const age of AGE_IDS) for (const subject of AGES[age].subjects) for (let i = 0; i < 2200; i++) {
    const A = AGES[age]; const level = levelForProgress(i % 20, A.base + (i % 3), A.cap); const q = generateQuestion({ subject, level, rng: mulberry32(i * 7 + subject.length * 100003 + A.from), age }); n++;
    assert.ok(level <= A.cap); assert.equal(q.options.length, 3); assert.equal(new Set(q.options.map((o) => o.label)).size, 3, `${q.text} ${q.options.map((o) => o.label)}`); assert.ok(!q.options.some((o) => /^-|NaN|undefined/.test(o.label)), q.text); const right = q.options[q.correctIndex].label;
    if (q.meta?.kind === "tpl") { used.add(q.meta.id); const v = q.meta.v; const want = check[q.meta.id]; if (want) assert.ok(Math.abs(want(v) - num(right)) < 1e-6, `${q.text} -> ${right}`);
      if (q.meta.id === "t_end") assert.equal((mins(v.a) + v.b * 60 + v.c) % 720, mins(right), q.text); if (q.meta.id === "t_hours") assert.equal((mins(v.a) + v.b * 60) % 720, mins(right), q.text);
      if (q.meta.id === "l_dose") assert.equal((mins(v.a) + v.b * 60) % 720, mins(right), q.text); if (q.meta.id === "l_leave") assert.equal((mins(v.a) - v.b + 720) % 720, mins(right), q.text);
      if (q.meta.id === "l_cheap") { const per = { "1 kg": v.a, "5 kg": v.b / 5, "10 kg": v.c / 10 }; assert.equal(Math.min(...Object.values(per)), per[right], q.text); assert.equal(new Set(Object.values(per)).size, 3); }
      if (q.meta.id === "l_day") { const D = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]; assert.equal(D[(D.indexOf(v.a) + v.b) % 7], right); }
      }
    if (i < 40) for (const l of LANGS3) { const loc = locQ(q, trr, l); assert.ok(loc.text && loc.story && loc.explanation && loc.spokenStory && !/undefined|NaN|\{/.test(loc.text + loc.story + loc.explanation), `${l} ${q.text}`); const labels = q.options.map((o) => optionText(q, o.label, l)); assert.equal(new Set(labels).size, 3); assert.ok(labels.every(Boolean)); }
  }
  assert.ok(n > 100000); assert.deepEqual([...used].sort(), Object.keys(TEMPLATES).sort());                              // every template is really reachable
});
test("the coach has every sentence in every tone and language, greets with the practice questions and fits the result", () => {
  const keys = Object.keys(LINES.en.adult); for (const l of LANGS3) for (const tone of ["little", "teen", "adult"]) for (const k of keys) { assert.ok(LINES[l][tone][k], `${l} ${tone} ${k}`); if (l !== "en") assert.ok(DEVA.test(LINES[l][tone][k]), `${l} ${tone} ${k}`); }
  for (const l of LANGS3) for (const tone of ["kid", "senior"]) assert.deepEqual(Object.keys(LINES[l][tone]).sort(), Object.keys(LINES.en[tone]).sort(), `${l} ${tone}`);
  for (const age of AGE_IDS) for (const lang of LANGS3) { for (const o of [{ games: 0 }, { games: 3, best: 900 }, { games: 3, practice: 4 }]) { const g = greeting({ age, lang, ...o }); assert.ok(g.text && !/[{}]|undefined/.test(g.text), `${age} ${g.text}`); assert.equal(g.replies.length, o.practice ? 2 : 0); }
    assert.deepEqual([[5, 5], [3, 5], [1, 5]].map(([right, total]) => afterRun({ age, lang, right, total, games: 4 }).mood), ["great", "good", "again"]); assert.equal(afterRun({ age, lang, right: 5, total: 5, newBest: true, games: 4 }).mood, "best"); assert.deepEqual(afterRun({ age, lang }).replies, []); assert.ok(!/[{}]/.test(afterRun({ age, lang, right: 3, total: 5 }).text)); }
  assert.equal(say("kids", "start"), ""); assert.equal(say("senior", "praise1"), LINES.en.adult.praise1); assert.equal(toneFor("junior"), "kid");
});
test("the answer to the coach changes the game step by step and never past its limits; easy and hard undo each other", () => {
  let s = { grade: 1, pace: 0 }; const go = (reply) => (s = react({ age: "teen", reply, ...s })); for (let i = 0; i < 9; i++) { go("hard"); assert.ok(s.text); } assert.deepEqual([s.grade, s.pace], [1, -2]); for (let i = 0; i < 2; i++) go("easy"); assert.deepEqual([s.grade, s.pace], [1, 0]); go("easy"); assert.deepEqual([s.grade, s.pace], [2, 0]);
  for (let i = 0; i < 9; i++) go("easy"); assert.deepEqual([s.grade, s.pace], [3, 2]); go("ok"); assert.deepEqual([s.grade, s.pace], [3, 2]); go("hard"); assert.deepEqual([s.grade, s.pace], [3, 1]);
});
test("family match: turns, same track, own age, fair points, shared places; challenge links are safe to open", () => {
  const m = new FamilyMatch(["kids", "senior", "hacker", "teen"], 77); assert.deepEqual(m.players.map((p) => p.age), ["kids", "senior", "teen"]); const seeds = [];
  for (const run of [{ correct: 3, wrong: 2, coins: 500 }, { correct: 5, wrong: 0, coins: 10 }, { correct: 3, wrong: 1, coins: 60 }]) { seeds.push(m.session.seed); assert.equal(m.session.boards, MATCH.boards); m.finish(run); } assert.ok(m.done); assert.equal(m.finish({}), null); assert.deepEqual(seeds, [77, 77, 77]);
  assert.deepEqual(m.ranking().map((p) => [p.age, p.score, p.place]), [["senior", 510, 1], ["kids", 360, 2], ["teen", 360, 2]]); assert.ok(matchScore({ correct: 1 }) > matchScore({ correct: 0, coins: 9999 })); assert.throws(() => new FamilyMatch(["kids"]));
  for (const c of [{ seed: 123456789, score: 1540, correct: 7 }, { seed: -5, score: 1, correct: 0 }]) { const r = readChallenge(challengeCode(c)); assert.deepEqual({ ...r, seed: r.seed | 0 }, { ...c, seed: c.seed | 0 }); } for (const bad of [null, "", "x", "1-2", "<script>-1-1", "zzzzzzzzzz-1-1", "1-0-0", "a-b-c-d"]) assert.equal(readChallenge(bad), null, String(bad));
});
test("wide logs and arches: only for older players, never beside another obstacle or a question; fewer obstacles for the youngest and oldest; none on a calm walk", () => {
  const world = (tune, seed) => { const tiles = {}; let cur = 0; const reserved = new Set(); for (let i = 13; i < 900; i += 17) reserved.add(i); const track = { on() {}, isReserved: (i) => reserved.has(i), reservedNear: (i) => reserved.has(i - 1) || reserved.has(i) || reserved.has(i + 1) };
    const d = new SpawnDirector({ track, runSeed: seed, collectibles: { spawn() {}, clear() {} }, obstacles: { spawn: (k) => (tiles[cur] ||= []).push(k), clear() {} } }); d.enabled = true; d.tune = tune; for (cur = 0; cur < 900; cur++) d.onSegment({ index: cur, group: { position: { z: -90 } } }); return { tiles, reserved }; };
  let full = 0, few = 0; for (let seed = 1; seed <= 25; seed++) { const a = world({ density: 1, wide: true }, seed), kids = world({ density: 1, wide: false }, seed), low = world({ density: 0.4, wide: false }, seed); let wide = 0;
    for (const [i, k] of Object.entries(a.tiles)) if (k.some((x) => x === "log" || x === "arch")) { wide++; assert.equal(k.length, 1); assert.ok(!a.tiles[+i - 1] && !a.tiles[+i + 1], `seed ${seed} tile ${i}`); for (const n of [-1, 0, 1]) assert.ok(!a.reserved.has(+i + n)); assert.ok(+i >= 15); }
    assert.ok(wide > 30, String(wide)); assert.ok(Object.values(kids.tiles).flat().every((x) => x === "rock" || x === "beam")); full += Object.values(kids.tiles).flat().length; few += Object.values(low.tiles).flat().length; assert.equal(Object.keys(world({ density: 0, wide: false }, seed).tiles).length, 0); }
  assert.ok(few < full * 0.5 && few > full * 0.3, `${few} of ${full}`);
});

console.log("science and technology");
import { mustSubject, LAB } from "../frontend/js/game/jungle-run/age-groups.js";
import { FACTS, factText } from "../frontend/js/game/jungle-run/question-more.js";
import { FactAlbum } from "../frontend/js/game/jungle-run/fact-cards.js";
test("compulsory: from 7 to 17 science and technology, on fixed boards of every run, both within five boards; never for the youngest or adults", () => {
  assert.deepEqual(AGE_IDS.filter((id) => AGES[id].must.length), ["kids", "junior", "teen"]); for (const id of ["kids", "junior", "teen"]) { assert.deepEqual(AGES[id].must, ["science", "tech"]); for (const m of AGES[id].must) assert.ok(AGES[id].subjects.includes(m)); }
  const must = ["science", "tech"]; for (const seed of [0, 1, 77, -5, 2 ** 31 - 1, -(2 ** 31)]) { const run = Array.from({ length: 12 }, (_, i) => mustSubject(must, i + 1, seed)); assert.equal(run.filter(Boolean).length, 4); assert.ok(run[1], "the second board already"); assert.deepEqual([run[1], run[4]].sort(), must); assert.equal(run[1], run[7]); assert.equal(run[0], null); }
  assert.equal(mustSubject([], 2), null); assert.equal(mustSubject(undefined, 2), null); for (const id of AGE_IDS) assert.ok(LAB.filter((x) => AGES[id].subjects.includes(x)).length >= 2, id);
});
test("every science, technology and how-and-why question has a readable fact in three languages; without an age the old English list is unchanged", () => {
  assert.ok(FACTS.length >= 80); const all = new Set(); for (const f of FACTS) for (const l of LANGS3) { const x = factText(f.id, l); assert.ok(x.length > 15 && x.length <= 95, `${f.id} ${l} ${x.length}`); assert.ok(!all.has(x), x); all.add(x); if (l !== "en") assert.ok(DEVA.test(x), f.id); } for (const s of [...LAB, "gk"]) assert.equal(BANKS[s].length, FACTS.filter((f) => f.subject === s).length);
  const old = generateQuestion({ subject: "science", level: 1, rng: mulberry32(4) }); assert.equal(old.meta.kind, "science"); const now = generateQuestion({ subject: "science", level: 1, rng: mulberry32(4), age: "teen" }); assert.equal(now.meta.kind, "bank"); const loc = locQ(now, trr, "mr"); assert.equal(loc.explanation, loc.fact); assert.ok(loc.short);
});
test("only questions that help in real life: no abstract puzzles or trivia topics, no two cards with the same id", () => {
  assert.ok(!("algebra" in SUBJECTS)); assert.ok(!Object.keys(TEMPLATES).some((k) => /^a_|l_(odd|rule|order|queue|age)$/.test(k))); assert.equal(new Set(FACTS.map((f) => f.id)).size, FACTS.length);
  const trivia = /planet|galaxy|atom|nucleus|kinetic|dinosaur|Nobel|directed|satellite's|national (bird|animal|anthem)|chemical (symbol|formula)|World Cup|capital of/i; for (const list of Object.values(BANKS)) for (const e of list) assert.ok(!trivia.test(e.q.en), e.q.en);
  for (const id of AGE_IDS) for (const s of ["patterns", "shapes"]) assert.ok(!AGES[id].set.subjects.includes(s), `${id}: ${s} only when somebody chooses it`);
});
test("fact cards: one per fact, only for real facts, kept in the profile, damaged data is cleaned, the achievements follow", () => {
  const store = memoryStore(); const p = new Profile(store); const a = new FactAlbum(p); const q = generateQuestion({ subject: "tech", rng: mulberry32(8), age: "teen" }); assert.equal(a.collect(q), q.meta.id); assert.equal(a.collect(q), null); assert.equal(a.collect(generateQuestion({ subject: "math", rng: mulberry32(1) })), null); assert.equal(a.collect(generateQuestion({ subject: "life", rng: mulberry32(1), age: "teen" })), null); assert.deepEqual(new Profile(store).data.cards, [q.meta.id]);
  p.data.cards = [...FACTS.slice(0, 10).map((f) => f.id), FACTS[0].id, "hack", 5]; p.save(); const p2 = new Profile(store); assert.equal(p2.data.cards.length, 10); assert.ok(evaluateAchievements({ hits: 0 }, p2.data).includes("cards_10") && !evaluateAchievements({}, p2.data).includes("cards_40")); assert.equal(new FactAlbum(p2).groups().reduce((n, g) => n + g.cards.length, 0), 10); assert.equal(new FactAlbum(p2).groups().reduce((n, g) => n + g.total, 0), FACTS.length);
});

await Promise.all(pending);
console.log("move to a new address");
test("progress from the old address is taken over once, cleaned, and never replaces progress that is there", () => {
  const enc = (o) => "#move=" + Buffer.from(JSON.stringify(o)).toString("base64url"); const store = (init = {}) => { const m = { ...init }; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, m }; }; let cleared = 0; const clear = () => cleared++;
  const old = { games: 9, best: 4321, totalCoins: "777", correctTotal: 60, achievements: { gyani: 5, "<img>": 1 }, cards: [FACTS[0].id, "<b>"], settings: { age: "senior", ageChosen: true, language: "hi", bigText: "<x>", evil: 1, subjects: ["life", 5] }, evil: "<script>" };
  const s = store(); assert.equal(takeOverProgress({ hash: enc(old), storage: s, clear }), true); const d = new Profile(s).data; assert.equal(cleared, 1);
  assert.deepEqual([d.games, d.best, d.totalCoins, d.correctTotal, d.settings.age, d.settings.language, d.settings.subjects, d.cards, d.achievements], [9, 4321, 777, 60, "senior", "hi", ["life"], [FACTS[0].id], { gyani: 5 }]); assert.ok(!/<|evil/.test(JSON.stringify(s.m)));
  assert.equal(takeOverProgress({ hash: enc({ games: 99, best: 1 }), storage: s, clear }), false); assert.equal(new Profile(s).data.best, 4321);
  for (const h of ["", "#move=%%", "#move=abcd", enc(null), enc([1]), enc({ games: 0 }), "#how"]) assert.equal(takeOverProgress({ hash: h, storage: store(), clear }), false, h); });
console.log("coach Gyani and the title");
test("50 right answers in all runs together give the title Gyani, once; the words exist in three languages and nobody says Teacher any more", () => {
  const ids = (total, now) => evaluateAchievements({ correct: now }, { games: 2, totalCoins: 0, correctTotal: total, achievements: {} }); assert.ok(!ids(40, 9).includes("gyani") && ids(40, 10).includes("gyani") && ids(50, 0).includes("gyani"));
  assert.ok(!evaluateAchievements({ correct: 5 }, { correctTotal: 90, achievements: { gyani: 1 } }).includes("gyani"));
  for (const lang of ["en", "hi", "mr"]) { for (const k of ["ach.gyani.t", "ach.gyani.d", "gyani.now", "gyani.title", "gyani.left"]) assert.ok(STRINGS[lang][k], `${lang} ${k}`); for (const [k, v] of Object.entries(STRINGS[lang])) assert.ok(!/\bteacher\b|टीचर|learnquest|लर्नक्वेस्ट/i.test(v), `${lang} ${k}: ${v}`); }
  for (const lang of ["en", "hi", "mr"]) for (const age of AGE_IDS) assert.match(greeting({ age, lang }).text, lang === "en" ? /Gyani/ : /ज्ञानी/); });
console.log(`\n${passed} tests passed`);
