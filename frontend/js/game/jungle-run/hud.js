/** Thin DOM HUD: only writes to the DOM when a value actually changes. */
import { t } from "./i18n.js";

export class Hud {
  constructor(doc = document) {
    const $ = (id) => doc.getElementById(id);
    this.el = {
      score: $("hudScore"), coins: $("hudCoins"), tokens: $("hudTokens"), distance: $("hudDistance"), hearts: $("hudHearts"),
      multi: $("hudMulti"), combo: $("hudCombo"), streak: $("hudStreak"), power: $("hudPower"), banner: $("questionBanner"), teacher: $("hudTeacher"), readBar: $("readBar"), readyBtn: $("readyBtn"), listenBtn: $("listenBtn"), readHint: $("readHint"), bannerText: $("questionText"), toast: $("toast"),
      loading: $("loadingScreen"), loadBar: $("loadBar"), loadText: $("loadText"), menu: $("menuScreen"), pause: $("pauseScreen"),
      over: $("gameOverScreen"), overStats: $("overStats"), error: $("errorBox"), errorText: $("errorText"), hud: $("hud"), best: $("bestScore"), loadDevice: $("loadDevice"), coach: $("coach"), coachText: $("coachText"), coachStep: $("coachStep"), overReview: $("overReview"), overAch: $("overAch"), answers: $("answerRow"), overDaily: $("overDaily"), overSaved: $("overSaved"), menuStats: $("menuStats"),
    };
    this.last = {}; this.toastTimer = 0;
    this._watchLayout(doc);
  }
  /** Chips wrap to several rows on a phone. Publish where they end (--chips-bottom) and where the power-up chips end (--hud-bottom) so the power-ups, the question banner and the messages sit BELOW them instead of on top. */
  _watchLayout(doc) {
    try {
      const chips = doc.querySelector("#hud .chips"), power = this.el.power, root = doc.documentElement;
      if (!chips || typeof ResizeObserver === "undefined") return;
      const run = () => {
        const cb = Math.ceil(chips.getBoundingClientRect().bottom);
        root.style.setProperty("--chips-bottom", `${cb}px`);
        const pb = power && !power.hidden ? Math.ceil(power.getBoundingClientRect().bottom) : 0;
        const hb = Math.max(cb, pb); root.style.setProperty("--hud-bottom", `${hb}px`);
        const bn = this.el.banner, bb = bn && !bn.hidden ? Math.ceil(bn.getBoundingClientRect().bottom) : 0;
        root.style.setProperty("--msg-top", `${Math.max(hb, bb)}px`);
      };
      this._layout = run; const ro = new ResizeObserver(run); ro.observe(chips); if (power) ro.observe(power); if (this.el.banner) ro.observe(this.el.banner);
      addEventListener("resize", run); run();
    } catch (e) { /* layout hint only */ }
  }
  _set(key, el, value) { if (this.last[key] !== value && el) { el.textContent = value; this.last[key] = value; } }
  update(s) {
    this._set("score", this.el.score, String(Math.floor(s.score)));
    this._set("coins", this.el.coins, String(s.coins));
    this._set("tokens", this.el.tokens, String(s.tokens));
    this._set("distance", this.el.distance, `${Math.floor(s.distance)} m`);
    const hearts = "\u2764".repeat(Math.max(0, s.lives)) + "\u2661".repeat(Math.max(0, s.maxLives - s.lives));
    this._set("hearts", this.el.hearts, hearts);
    if (this.el.combo) { const on = s.combo >= 3; this._set("combo", this.el.combo, on ? t("hud.combo", { n: s.combo }) : ""); this.el.combo.hidden = !on; }
    if (this.el.streak) { const on = s.streak >= 2; this._set("streak", this.el.streak, on ? t("hud.streak", { n: s.streak }) : ""); this.el.streak.hidden = !on; }
    if (this.el.power) {
      const key = (s.power || []).map((p) => `${p.id}:${Math.ceil(p.left)}`).join("|");
      if (this.last.power !== key) {
        this.last.power = key; this.el.power.hidden = !key;
        this.el.power.innerHTML = (s.power || []).map((p) => `<span class="pw" style="--c:${p.color}">${p.icon} ${t(`pu.${p.id}.label`)} <b>${Math.ceil(p.left)}s</b></span>`).join("");
        if (this._layout) this._layout();
      }
    }
    if (this._layout && (this.last.combo !== this.last._lc || this.last.streak !== this.last._ls)) { this.last._lc = this.last.combo; this.last._ls = this.last.streak; this._layout(); }
    if (this.el.multi) { const on = s.multiplier > 1; this._set("multi", this.el.multi, on ? t("hud.multi", { n: s.multiplier, s: Math.ceil(s.multiplierLeft) }) : ""); this.el.multi.hidden = !on; }
  }
  progress(p) {
    if (this.el.loadBar) this.el.loadBar.style.width = `${Math.round(p.fraction * 100)}%`;
    this._set("loadText", this.el.loadText, t("load.text", { label: p.label || t("load.assets"), pct: Math.round(p.fraction * 100) }));
  }
  show(name, on = true) { const e = this.el[name]; if (e) e.hidden = !on; }
  coach(text, step = "") { if (!this.el.coach) return; this.el.coach.hidden = !text; this.el.coachText.textContent = text || ""; if (this.el.coachStep) this.el.coachStep.textContent = step; }
  device(text) { if (this.el.loadDevice) this.el.loadDevice.textContent = text; }
  banner(text) { if (!this.el.banner) return; if (!text) this.answers(null); this.el.banner.hidden = !text; document.body.classList.toggle("has-question", !!text); this._set("banner", this.el.bannerText, text || ""); }
  /** The three answers in the banner, in lane order with the colours and shapes of the lanes: readable from the start, also on a small phone. */
  answers(labels) {
    const el = this.el.answers; if (!el) return; el.hidden = !labels; this._lane = -1; el.replaceChildren();
    (labels || []).forEach((label, i) => { const c = document.createElement("span"); c.className = `ans a${i}`; const s = document.createElement("i"); s.textContent = ["\u25CF", "\u25B2", "\u25A0"][i]; const b = document.createElement("b"); b.textContent = label; c.append(s, b); el.append(c); });
    if (labels) this._fitWords(el);
  }
  /** A long word ("Toothpaste") gets smaller letters instead of a break in the middle; never below 9px. */
  _fitWords(el) {
    for (const chip of el.children) {
      const b = chip.querySelector("b"); if (!b || !chip.clientWidth) continue; chip.style.fontSize = ""; b.style.overflowWrap = "normal";
      let size = parseFloat(getComputedStyle(chip).fontSize); while (b.scrollWidth > b.clientWidth + 1 && size > 9.9) chip.style.fontSize = `${(size -= 1)}px`;
      b.style.overflowWrap = "";
    }
  }
  /** marks the lane the runner is in */
  answerLane(i) { const el = this.el.answers; if (!el || el.hidden || this._lane === i) return; this._lane = i; [...el.children].forEach((c, k) => c.classList.toggle("on", k === i)); }
  answerResult(chosen, correct) { const el = this.el.answers; if (el) [...el.children].forEach((c, k) => { c.classList.remove("on"); c.classList.toggle("right", k === correct); c.classList.toggle("wrong", k === chosen && k !== correct); c.classList.toggle("dim", k !== chosen && k !== correct); }); this._lane = 9; }
  /** "teacher is close" hint in the top bar */
  teacherChip(text) { const el = this.el.teacher; if (!el || this._tc === text) return; this._tc = text; el.hidden = !text; el.textContent = text || ""; }
  /** reading time: the banner grows to the middle of the screen with a countdown bar and a "Ready!" button */
  reading(on, frac = 0, hint = "", timed = true) {
    const b = this.el.banner; if (!b) return; b.classList.toggle("reading", !!on);
    if (this.el.readBar) { this.el.readBar.hidden = !on || !timed; this.el.readBar.firstElementChild.style.width = `${Math.round(frac * 100)}%`; }
    if (this.el.readyBtn) this.el.readyBtn.hidden = !on; if (this.el.listenBtn) this.el.listenBtn.hidden = !on;
    if (this.el.readHint) { this.el.readHint.hidden = !on; if (on && this._rh !== hint) { this._rh = hint; this.el.readHint.textContent = hint; } }
  }
  toast(text, kind = "good", ms = 1700) {
    const t = this.el.toast; if (!t) return;
    t.textContent = text; t.className = `toast ${kind}`; t.hidden = false;
    clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  error(message) { if (this.el.error) { this.el.error.hidden = false; this.el.errorText.textContent = message; } }
}
