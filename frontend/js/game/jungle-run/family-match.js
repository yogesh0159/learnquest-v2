/**
 * Family match: 2 to 4 people share one phone.  Everybody runs the same track, but at the speed and with the questions of the own age, so a
 * grandmother can really win against her grandson.  Five question boards each; nothing is saved to anybody's account.  Pure logic (unit-tested).
 */
import { AGES } from "./age-groups.js";

export const MATCH = Object.freeze({ min: 2, max: 4, boards: 5, right: 100, coin: 1, maxCoins: 60 });
export const FACES = Object.freeze(["\u{1F981}", "\u{1F42F}", "\u{1F418}", "\u{1F99A}"]);           // animals, not names: nobody has to type anything

/** 100 for every right answer; coins only decide between equals */
export const matchScore = (run) => (run.correct || 0) * MATCH.right + Math.min(MATCH.maxCoins, Math.floor(run.coins || 0)) * MATCH.coin;

export class FamilyMatch {
  constructor(ages, seed = (Math.random() * 1e9) | 0) {
    const list = ages.filter((a) => a in AGES).slice(0, MATCH.max); if (list.length < MATCH.min) throw new Error("A family match needs at least two players");
    this.seed = seed; this.turn = 0; this.players = list.map((age, i) => ({ id: i, face: FACES[i], age, score: null, correct: 0, asked: 0, coins: 0 }));
  }
  get current() { return this.players[this.turn] || null; }
  get done() { return this.turn >= this.players.length; }
  /** what the game needs to know for this turn */
  get session() { return { kind: "family", age: this.current.age, seed: this.seed, boards: MATCH.boards }; }
  finish(run) { const p = this.current; if (!p) return null; Object.assign(p, { score: matchScore(run), correct: run.correct || 0, asked: (run.correct || 0) + (run.wrong || 0), coins: Math.floor(run.coins || 0) }); this.turn++; return p; }
  /** best first; equal scores share a place */
  ranking() { const l = this.players.filter((p) => p.score !== null).sort((a, b) => b.score - a.score || a.id - b.id); return l.map((p) => ({ ...p, place: 1 + l.filter((q) => q.score > p.score).length })); }
}

/* ---- challenge a friend: the link carries only the track number and the result, no name and no account ---- */
export const challengeCode = ({ seed, score, correct }) => [seed >>> 0, Math.max(0, Math.floor(score)), Math.max(0, correct | 0)].map((n) => n.toString(36)).join("-");
export function readChallenge(code) {
  const m = /^([0-9a-z]{1,7})-([0-9a-z]{1,6})-([0-9a-z]{1,3})$/.exec(String(code || "")); if (!m) return null;
  const [seed, score, correct] = m.slice(1).map((x) => parseInt(x, 36)); return seed <= 0xffffffff && score > 0 ? { seed: seed | 0, score, correct } : null;
}
