/**
 * Fact cards: a right answer to a science, technology or "how and why" question unlocks its fact as a card that stays in the album.
 * FactAlbum = pure logic (unit-tested), CardsUi = the album on the screen.
 */
import { FACTS, factText } from "./question-more.js";
import { i18n, t } from "./i18n.js";

const KNOWN = new Map(FACTS.map((f) => [f.id, f]));

export class FactAlbum {
  constructor(profile) { this.profile = profile; }
  get ids() { return (this.profile.data.cards ||= []); }
  get total() { return FACTS.length; }
  /** @returns {string|null} the id when this right answer found a NEW card */
  collect(q) { const id = q?.meta?.id; if (q?.meta?.kind !== "bank" || !KNOWN.has(id) || this.ids.includes(id)) return null; this.ids.push(id); this.profile.save(); return id; }
  /** newest first, per subject */
  groups() { return ["science", "tech", "why", "gk"].map((subject) => ({ subject, total: FACTS.filter((f) => f.subject === subject).length, cards: this.ids.filter((id) => KNOWN.get(id)?.subject === subject).reverse().map((id) => KNOWN.get(id)) })); }
}

export class CardsUi {
  constructor(game) {
    this.game = game; const root = this.root = document.createElement("section"); root.id = "cardsScreen"; root.className = "screen"; root.hidden = true; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); this.card = document.createElement("div"); this.card.className = "card"; root.append(this.card); document.body.append(root);
    game.events.addEventListener("language-changed", () => { if (!root.hidden) this.open(); });
  }
  open() {
    const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }; const album = this.game.album, nodes = [make("h1", "", t("cards.title")), make("p", "", t(album.ids.length ? "cards.sub" : "cards.empty", { n: album.ids.length, m: album.total }))];
    for (const g of album.groups()) {
      nodes.push(make("h3", "cardhead", `${t(`subj.${g.subject}`)}  ${g.cards.length}/${g.total}`));
      for (const c of g.cards) { const row = make("div", "fact"); row.append(make("span", "", c.icon), make("p", "", factText(c.id, i18n.lang))); const b = make("button", "", "\u{1F50A}"); b.type = "button"; b.setAttribute("aria-label", t("q.listen")); b.addEventListener("click", () => this.game.speaker.speak(factText(c.id, i18n.lang), true)); if (this.game.speaker.supported) row.append(b); nodes.push(row); }
      if (g.cards.length < g.total) nodes.push(make("div", "fact locked", `\u{1F512} ${t("cards.more", { n: g.total - g.cards.length })}`));
    }
    const back = make("button", "primary", t("cards.close")); back.type = "button"; back.addEventListener("click", () => this.close()); nodes.push(back); this.card.replaceChildren(...nodes); this.root.hidden = false; this.game.blockStart = true; this.card.scrollTop = 0;
  }
  close() { this.root.hidden = true; this.game.blockStart = false; this.game.speaker.cancel(); }
}
