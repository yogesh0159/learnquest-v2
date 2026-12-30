/**
 * Saves finished Jungle Runs to the family account, so that the parent dashboard shows them.
 *  - only when a CHILD is signed in; guests and the "sandbox" stay on the device as before;
 *  - every run is first written to a small queue on the device, then sent: a run played offline is sent the next time there is internet;
 *  - a queued run belongs to the child who played it (never sent under a brother's or sister's name) and has its own id (sending twice counts once).
 */
const KEY = "lq_jungle_queue"; const MAX = 40;

/** id of the signed-in child, or null (reads the token that js/api.js saved; the server checks it for real) */
export function signedInChild(storage) {
  try {
    if (storage.getItem("lq_role") !== "child") return null; const token = storage.getItem("lq_token"); if (!token) return null;
    const body = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); const p = JSON.parse(atob(body)); return p.role === "child" && p.id ? { id: String(p.id), token } : null;
  } catch { return null; }
}
const newId = () => (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

export class ProgressSync {
  constructor({ storage = globalThis.localStorage, fetchFn = (...a) => globalThis.fetch(...a), apiBase = "", now = () => Date.now(), timeoutMs = 8000 } = {}) { Object.assign(this, { storage, fetchFn, apiBase, now, timeoutMs }); this.busy = null; }
  _read() { try { const q = JSON.parse(this.storage.getItem(KEY) || "[]"); return Array.isArray(q) ? q.filter((x) => x && x.child && x.run?.runId) : []; } catch { return []; } }
  _write(q) { try { this.storage.setItem(KEY, JSON.stringify(q.slice(-MAX))); } catch { /* storage full or blocked: the run simply is not saved online */ } }
  pending(childId) { return this._read().filter((x) => x.child === childId).length; }

  /** @returns {boolean} true when the run was put in the queue (a child is signed in) */
  add(stats, { grade = 1 } = {}) {
    const me = signedInChild(this.storage); if (!me) return false;
    const run = { runId: newId(), playedAt: this.now(), score: Math.floor(stats.score || 0), distance: Math.floor(stats.distance || 0), coins: stats.coins || 0, bestStreak: stats.bestStreak || 0, durationSeconds: Math.max(1, Math.round(stats.seconds || 0)), grade, tally: JSON.parse(JSON.stringify(stats.tally || {})) };
    this._write([...this._read(), { child: me.id, run }]); return true;
  }
  /** Send everything that waits for the signed-in child. @returns {Promise<"none"|"saved"|"later"|"signin">} */
  flush() { return (this.busy ||= this._flush().finally(() => { this.busy = null; })); }
  async _flush() {
    const me = signedInChild(this.storage); if (!me) return "none"; let sent = 0;
    for (const item of this._read().filter((x) => x.child === me.id)) {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), this.timeoutMs); let status = 0;
      try { status = (await this.fetchFn(`${this.apiBase}/api/game/jungle-run`, { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json", Authorization: `Bearer ${me.token}` }, body: JSON.stringify(item.run) })).status; } catch { /* offline */ } finally { clearTimeout(timer); }
      if (status === 401) return "signin";                                       // the sign-in is too old: keep the run, it is sent after the next sign-in
      if (status === 0 || status === 404 || status === 429 || status >= 500) return "later";       // no internet / a server that does not know this yet: keep the run
      this._write(this._read().filter((x) => x.run.runId !== item.run.runId)); if (status < 300) sent++;       // saved, or refused for good (400 / 409): never try it again
    }
    return sent ? "saved" : "none";
  }
}
