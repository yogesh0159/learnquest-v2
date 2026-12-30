/**
 * Practice box: a question the child got wrong comes back until it was answered right twice (in a row).
 *  - every second question board may bring one back, never one that was on one of the last two boards;
 *  - a right answer counts once, the second right answer takes it out of the box ("learned"); another wrong answer starts the count again;
 *  - it lives in the saved profile, so a mistake of today also returns tomorrow.  Pure logic, no graphics (unit-tested).
 */
import { shuffle } from "./rng.js";

export const PRACTICE = Object.freeze({ max: 20, rightsNeeded: 2, every: 2 });
export const practiceKey = (q) => `${q.subject}|${q.meta?.kind === "compare" ? [q.meta.big ? "big" : "small", ...q.meta.list].join(",") : q.text}`;

/** Only plain, complete entries survive (saved data can be old or damaged). */
export function cleanPractice(list) {
  return (Array.isArray(list) ? list : []).filter((e) => e && typeof e.key === "string" && typeof e.text === "string" && typeof e.subject === "string" && Array.isArray(e.values) && e.values.length === 3
    && new Set(e.values.map(String)).size === 3 && e.values.every((v) => ["string", "number"].includes(typeof v))).slice(-PRACTICE.max)
    .map((e) => ({ key: e.key, subject: e.subject, level: Number(e.level) || 1, text: e.text, values: e.values, explanation: String(e.explanation || ""), spoken: String(e.spoken || e.text), meta: e.meta && typeof e.meta === "object" ? e.meta : null, right: Math.max(0, Number(e.right) || 0) }));
}

export class PracticeBox {
  constructor(profile) { this.profile = profile; }
  get list() { return (this.profile.data.practice ||= []); }

  /** @returns {"added"|"again"|"closer"|"learned"|null} what this answer did to the box */
  record(q, correct) {
    const key = practiceKey(q); const i = this.list.findIndex((e) => e.key === key); let what = null;
    if (!correct) {
      if (i >= 0) { this.list[i].right = 0; what = "again"; }
      else {
        const answer = q.options[q.correctIndex].value;                         // values[0] is always the right answer; the board shuffles them again
        this.list.push({ key, subject: q.subject, level: q.level || 1, text: q.text, values: [answer, ...q.options.map((o) => o.value).filter((v) => v !== answer)], explanation: q.explanation, spoken: q.spoken, meta: q.meta || null, right: 0 });
        if (this.list.length > PRACTICE.max) this.list.shift(); what = "added";
      }
    } else if (i >= 0) { if (++this.list[i].right >= PRACTICE.rightsNeeded) { this.list.splice(i, 1); what = "learned"; } else what = "closer"; }
    if (what) this.profile.save();
    return what;
  }

  /**
   * The question to bring back on board number `asked` (1, 2, 3 ...), or null for a new one.
   * @param {{rng:()=>number, asked:number, subjects:string[], grade:number, recent:string[]}} ctx  recent = keys of the last boards
   */
  next({ rng, asked, subjects, grade = 1, recent = [], always = false }) {
    if ((!always && asked % PRACTICE.every !== 0) || !this.list.length) return null;
    const e = this.list.find((x) => (always || (subjects.includes(x.subject) && x.level <= grade + 2)) && !recent.includes(x.key)); if (!e) return null;
    const values = shuffle(rng, [...e.values]);
    return { id: `p${asked}`, subject: e.subject, level: e.level, text: e.text, options: values.map((v) => ({ label: String(v), value: v })), correctIndex: values.indexOf(e.values[0]), explanation: e.explanation, spoken: e.spoken, meta: e.meta, practice: true };
  }
}
