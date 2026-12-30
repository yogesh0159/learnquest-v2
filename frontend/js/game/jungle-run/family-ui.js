/** Screens of the family match: who plays -> pass the phone -> run -> ... -> the winners.  All rules are in family-match.js. */
import { AGES, AGE_IDS } from "./age-groups.js";
import { FamilyMatch, FACES, MATCH } from "./family-match.js";
import { t } from "./i18n.js";

const MEDAL = ["\u{1F947}", "\u{1F948}", "\u{1F949}", "\u{1F3C5}"];
const el = (tag, cls = "", text = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const button = (text, cls, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };

export class FamilyUi {
  constructor(game) {
    this.game = game; this.ages = [game.profile.settings.age, game.profile.settings.age === "adult" ? "kids" : "adult"]; this.match = null; this.paid = false;
    this.root = el("section", "screen"); this.root.id = "familyScreen"; this.root.hidden = true; this.root.setAttribute("role", "dialog"); this.root.setAttribute("aria-modal", "true"); this.card = el("div", "card"); this.root.append(this.card); document.body.append(this.root);
    game.events.addEventListener("turn-over", (e) => { if (!this.match) return; const p = this.match.finish(e.detail); this.match.done ? this.podium() : this.handover(p); });
    game.events.addEventListener("menu", () => { if (this.match || !this.root.hidden) this.close(false); });                  // left from the pause screen
    game.events.addEventListener("language-changed", () => { if (!this.root.hidden) this.view?.(); });
  }
  _show(view, ...nodes) { this.view = view; this.card.replaceChildren(...nodes); this.root.hidden = false; this.game.blockStart = true; this.card.scrollTop = 0; }
  open() { this.match = null; this.setup(); }
  close(toMenu = true) { this.root.hidden = true; this.match = null; this.view = null; this.game.blockStart = false; this.game.session = null; if (toMenu) { if (this.game.state === "gameover") this.game.toMenu(); else this.game.applyAccessibility(); } }

  setup() {
    const rows = this.ages.map((age, i) => {
      const row = el("div", "fam-row"); row.append(el("span", "fam-face", FACES[i])); const ages = el("div", "fam-ages");
      AGE_IDS.forEach((id) => { const b = button(`${AGES[id].icon} ${AGES[id].label}`, `fam-age ${id === age ? "on" : ""}`, () => { this.ages[i] = id; this.setup(); }); b.setAttribute("aria-pressed", String(id === age)); ages.append(b); });
      row.append(ages); return row;
    });
    const count = el("div", "row fam-count"); if (this.ages.length < MATCH.max) count.append(button(`+ ${t("fam.add")}`, "", () => { this.ages.push("kids"); this.setup(); })); if (this.ages.length > MATCH.min) count.append(button(`\u2212 ${t("fam.less")}`, "", () => { this.ages.pop(); this.setup(); }));
    this._show(() => this.setup(), el("h1", "", t("fam.title")), el("p", "", t("fam.how", { n: MATCH.boards })), ...rows, count, button(t("fam.start"), "primary", () => this.begin()), this._back());
  }
  _back() { const n = el("nav", "menu-nav"); n.append(button(t("over.menu"), "navbtn", () => this.close())); return n; }
  begin() { this.match = new FamilyMatch(this.ages); this.paid = false; this.handover(null); }
  _table(list) { const box = el("div", "fam-table"); list.forEach((p) => { const r = el("div", "fam-line"); r.append(el("span", "", p.place ? MEDAL[p.place - 1] : ""), el("span", "fam-face", p.face), el("span", "", AGES[p.age].label), el("span", "", t("fam.right", { a: p.correct, b: p.asked })), el("b", "", String(p.score))); box.append(r); }); return box; }
  handover(last) {
    const p = this.match.current; const done = this.match.players.filter((x) => x.score !== null); const nodes = [];
    if (last) nodes.push(el("p", "saved", t("fam.result", { face: last.face, n: last.score })));
    const face = el("div", "fam-big", p.face); nodes.push(face, el("h1", "", t("fam.turn", { face: "" }).trim()), el("p", "", t("fam.pass", { age: AGES[p.age].label })), button(t("fam.go"), "primary", () => this.run()));
    if (done.length) nodes.push(this._table(done)); nodes.push(this._back()); this._show(() => this.handover(last), ...nodes); if (last) this.game.audio.play("lifeUp");
  }
  async run() { this.root.hidden = true; const ok = await this.game.requestStart({ mode: "run", session: this.match.session, free: this.paid }); if (ok) this.paid = true; else this.close(false); }      // the whole match is one of the free runs
  podium() {
    const list = this.match.ranking(); const win = list.filter((p) => p.place === 1);
    this._show(() => this.podium(), el("div", "fam-big", win.map((p) => p.face).join(" ")), el("h1", "", t(win.length > 1 ? "fam.tie" : "fam.win")), this._table(list), button(t("fam.again"), "primary", () => this.begin()), button(t("fam.change"), "", () => this.setup()), this._back());
    this.game.audio.play("victory");
  }
}
