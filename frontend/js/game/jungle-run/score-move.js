/**
 * The website moved to a new address, and a browser keeps the progress per address.  The old address sends its visitor on with the progress
 * behind a "#move=" (that part of a link never reaches a server); here it is taken over once.
 *  - only when this address has no finished run yet: a link can never replace existing progress;
 *  - only known fields, numbers as numbers; everything then goes through the normal clean-up of Profile.
 */
import { ACHIEVEMENTS } from "./achievements.js";
import { Profile } from "./profile.js";

const NUMBERS = ["totalCoins", "best", "bestDistance", "games", "bestStreak", "correctTotal", "wrongTotal", "goalStars"];
const SETTINGS = { character: "string", age: "string", language: "string", trail: "string", grade: "number", pace: "number", ageChosen: "boolean", bigText: "boolean", tts: "boolean", teacherChase: "boolean" };
const decode = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));

/** @returns {boolean} true when progress was taken over */
export function takeOverProgress({ hash = location.hash, storage = localStorage, clear = () => history.replaceState(null, "", location.pathname + location.search) } = {}) {
  const m = /^#move=([\w-]{2,60000})$/.exec(hash || ""); if (!m) return false; clear();
  try {
    if (new Profile(storage).data.games > 0) return false;
    const raw = decode(m[1]); if (!raw || typeof raw !== "object") return false; const safe = { achievements: {}, settings: {}, tutorialDone: raw.tutorialDone === true };
    for (const k of NUMBERS) { const n = Math.floor(Number(raw[k])); safe[k] = Number.isFinite(n) ? Math.min(1e9, Math.max(0, n)) : 0; }
    for (const a of ACHIEVEMENTS) { const n = Number(raw.achievements?.[a.id]); if (n > 0 && Number.isFinite(n)) safe.achievements[a.id] = n; }
    for (const [k, type] of Object.entries(SETTINGS)) if (typeof raw.settings?.[k] === type) safe.settings[k] = raw.settings[k];
    if (Array.isArray(raw.settings?.subjects)) safe.settings.subjects = raw.settings.subjects.filter((x) => typeof x === "string").slice(0, 30);
    if (Array.isArray(raw.cards)) safe.cards = raw.cards.filter((x) => typeof x === "string").slice(0, 500);
    if (!safe.games) return false;
    let text = JSON.stringify(safe); const p = new Profile({ getItem: () => text, setItem: (_, v) => { text = v; } }); p.storage = storage; p.save(); return true;
  } catch { return false; }
}
