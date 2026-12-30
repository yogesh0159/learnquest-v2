/**
 * One game for every age.  An age group decides how fast the run is, how many obstacles there are, which subjects are offered, how hard the
 * questions are and how the coach talks.  Everything can still be changed in Settings afterwards.  "kids" is exactly the game as it always was.
 *   speed / top   factor on the running speed / the highest speed (m/s)      ramp  how quickly it gets faster
 *   density       share of the obstacles that really appear                  wide  logs and arches over all three lanes (jump / slide is the only way)
 *   must          compulsory subjects: they come in every run and cannot be switched off (science and technology at school age)
 *   base / cap    question level at "Easy" / the highest level               read  grade used for the reading time (1 = slow reader)
 */
export const AGES = Object.freeze({
  little: { icon: "\u{1F423}", label: "4\u20136",   from: 4,  speed: 0.74, top: 10.5, ramp: 0.4, density: 0.45, wide: false, base: 1, cap: 1, read: 1, voice: 0.8,
    must: [], subjects: ["count", "math", "compare", "shapes", "science", "tech", "life"], set: { subjects: ["count", "compare", "science", "tech", "life"], readTime: "ready", tts: true, bigText: true, teacherChase: false } },
  kids:   { icon: "\u{1F98A}", label: "7\u20139",   from: 7,  speed: 1,    top: 17,   ramp: 1,   density: 1,    wide: false, base: 1, cap: 4, read: 0, voice: 0.9,
    must: ["science", "tech"], subjects: ["math", "patterns", "spelling", "science", "tech", "why", "shapes", "compare", "money", "time", "logic", "life", "gk"], set: { subjects: ["math", "money", "why", "life", "gk"], readTime: "ready", tts: false, bigText: false, teacherChase: true } },
  junior: { icon: "\u{1F680}", label: "10\u201312", from: 10, speed: 1.08, top: 18,   ramp: 1.1, density: 1,    wide: true,  base: 2, cap: 5, read: 2, voice: 0.95,
    must: ["science", "tech"], subjects: ["math", "science", "tech", "why", "logic", "patterns", "spelling", "shapes", "money", "time", "percent", "life", "gk"], set: { subjects: ["math", "logic", "why", "money", "time", "life", "gk"], readTime: "ready", tts: false, bigText: false, teacherChase: true } },
  teen:   { icon: "\u{1F3A7}", label: "13\u201317", from: 13, speed: 1.2,  top: 20,   ramp: 1.4, density: 1,    wide: true,  base: 4, cap: 7, read: 3, voice: 1,
    must: ["science", "tech"], subjects: ["science", "tech", "why", "logic", "math", "percent", "money", "time", "life", "gk"], set: { subjects: ["logic", "why", "percent", "money", "life", "gk"], readTime: "short", tts: false, bigText: false, teacherChase: true } },
  adult:  { icon: "\u{1F4BC}", label: "18\u201359", from: 18, speed: 1.1,  top: 18.5, ramp: 1.2, density: 1,    wide: true,  base: 4, cap: 7, read: 3, voice: 1,
    must: [], subjects: ["money", "tech", "why", "logic", "science", "percent", "time", "math", "life", "gk"], set: { subjects: ["money", "tech", "why", "logic", "life", "gk"], readTime: "normal", tts: false, bigText: false, teacherChase: true } },
  senior: { icon: "\u{1F33F}", label: "60+",        from: 60, speed: 0.7,  top: 9.5,  ramp: 0.3, density: 0.4,  wide: false, base: 2, cap: 4, read: 1, voice: 0.85,
    must: [], subjects: ["money", "tech", "why", "logic", "science", "math", "time", "patterns", "life", "gk"], set: { subjects: ["money", "tech", "why", "logic", "life", "gk"], readTime: "ready", tts: false, bigText: true, teacherChase: false } },
});
/** the science lab: only these subjects, without obstacles */
export const LAB = Object.freeze(["science", "tech", "why"]);
export const AGE_IDS = Object.freeze(Object.keys(AGES));
/** the group for an age in years (a child profile from the server) */
export const ageGroupFor = (years) => { const n = Number(years); return Number.isFinite(n) && n > 0 ? AGE_IDS.filter((id) => AGES[id].from <= n).pop() || "little" : "kids"; };
/** how the coach talks: little | kid | teen | adult | senior */
export const toneFor = (age) => ({ little: "little", kids: "kid", junior: "kid", teen: "teen", adult: "adult", senior: "senior" }[age] || "kid");
/** `pace` -2 .. 2 comes from the coach ("How did it feel?") */
export const paceFactor = (pace = 0) => 1 + 0.08 * Math.max(-2, Math.min(2, Number(pace) || 0));

/** Which board of a run (1, 2, 3 ...) belongs to a compulsory subject: the 2nd, 5th, 8th ... in turn; `start` lets short runs begin with a different one. */
export const mustSubject = (must, board, start = 0) => (must?.length && board % 3 === 2 ? must[(Math.floor(board / 3) + Math.abs(start | 0)) % must.length] : null);
