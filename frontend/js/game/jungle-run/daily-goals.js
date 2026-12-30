/**
 * Daily goals: three small goals a day (the first is always about right answers).  They add up over all runs of the day, each one gives bonus coins,
 * all three give a daily star; days in a row are counted.  The goals depend only on the date and the class, so everybody in a family gets the same ones.
 * Pure logic with an injectable clock (unit-tested).
 */
import { mulberry32, shuffle } from "./rng.js";

export const GOALS = Object.freeze({                       // targets for Grade 1 / 2 / 3
  right:    { icon: "\u{1F4A1}", target: [3, 5, 8] },
  coins:    { icon: "\u{1FA99}", target: [30, 50, 80] },
  distance: { icon: "\u{1F45F}", target: [400, 700, 1000] },
  runs:     { icon: "\u{1F3C3}", target: [2, 2, 3] },
  tokens:   { icon: "\u{1F52E}", target: [1, 1, 2] },
});
export const GOAL_COINS = 20, ALL_COINS = 50;
const KEYS = Object.keys(GOALS);

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;      // the child's own calendar day, not UTC
const dayBefore = (key) => { const [y, m, d] = key.split("-").map(Number); return dayKey(new Date(y, m - 1, d - 1, 12)); };

export function goalsFor(key, grade = 1) {
  const seed = [...key].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7); const g = Math.min(3, Math.max(1, grade)) - 1;
  return ["right", ...shuffle(mulberry32(seed), KEYS.filter((k) => k !== "right")).slice(0, 2)].map((id) => ({ id, target: GOALS[id].target[g] }));
}
export function cleanDaily(d) {
  if (!d || typeof d !== "object" || typeof d.date !== "string" || !Array.isArray(d.goals) || d.goals.length !== 3 || !d.goals.every((g) => g && g.id in GOALS && g.target > 0)) return null;
  return { date: d.date, goals: d.goals.map((g) => ({ id: g.id, target: +g.target })), sum: Object.fromEntries(KEYS.map((k) => [k, Math.max(0, Number(d.sum?.[k]) || 0)])), done: (Array.isArray(d.done) ? d.done : []).filter((x) => x in GOALS) };
}

export class DailyGoals {
  constructor(profile, now = () => new Date()) { this.profile = profile; this.now = now; }
  /** today's goals; a new day starts with new goals and empty counters */
  get today() {
    const key = dayKey(this.now()); const d = this.profile.data;
    if (d.daily?.date !== key) d.daily = { date: key, goals: goalsFor(key, d.settings.grade), sum: Object.fromEntries(KEYS.map((k) => [k, 0])), done: [] };
    return d.daily;
  }
  _live(run) { return run ? { right: run.correct || 0, coins: run.coins || 0, distance: Math.floor(run.distance || 0), tokens: run.tokens || 0, runs: 0 } : {}; }
  /** for the menu: [{id, icon, value, target, done}] */
  view(run = null) { const t = this.today, live = this._live(run); return t.goals.map((g) => { const done = t.done.includes(g.id); return { ...g, icon: GOALS[g.id].icon, done, value: done ? g.target : Math.min(g.target, t.sum[g.id] + (live[g.id] || 0)) }; }); }
  /** days in a row with all three goals (0 when yesterday was missed) */
  get streak() { const d = this.profile.data; const key = this.today.date; return [key, dayBefore(key)].includes(d.goalDay) ? d.goalStreak || 0 : 0; }

  /** Pays out goals that are reached now (each once a day). @returns {{ids:string[], all:boolean, coins:number}} */
  check(run = null) {
    const t = this.today, d = this.profile.data; const ids = this.view(run).filter((g) => !g.done && g.value >= g.target).map((g) => g.id); if (!ids.length) return { ids, all: false, coins: 0 };
    t.done.push(...ids); let coins = ids.length * GOAL_COINS; const all = t.done.length === t.goals.length;
    if (all) { coins += ALL_COINS; d.goalStreak = d.goalDay === dayBefore(t.date) ? (d.goalStreak || 0) + 1 : 1; d.goalDay = t.date; d.goalStars = (d.goalStars || 0) + 1; }
    d.totalCoins += coins; this.profile.save(); return { ids, all, coins };
  }
  /** A finished run: its numbers are added to the day. */
  bank(run) { const s = this.today.sum, live = this._live(run); for (const k of KEYS) s[k] += live[k] || 0; s.runs++; this.profile.save(); return this.check(); }
}
