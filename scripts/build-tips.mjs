// Builds the "Real Life Hacks" pages and the sitemap from the questions of the game:   npm run tips:build   (--check: are the committed files up to date?)
//   frontend/tips/<en|hi|mr>/index.html + one page per topic, frontend/sitemap.xml, frontend/robots.txt
// Plain HTML with relative links and no inline script: the same files work on GitHub Pages, on the server and inside the apps.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BANKS } from "../frontend/js/game/jungle-run/question-more.js";
import { SITE } from "./site.mjs";
import { EXTRA, LANGS, TOPICS, UI } from "./tips-content.mjs";

const fe = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "frontend");
const ALL = Object.values(BANKS).flat();
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const find = (start) => { const hits = ALL.filter((e) => e.q.en.startsWith(start)); if (hits.length !== 1) throw new Error(`"${start}" fits ${hits.length} questions, it must fit exactly one`); return hits[0]; };
const tip = (e, lang) => { if (e.fact) return e.fact[lang]; const k = Object.keys(EXTRA).find((x) => e.q.en.startsWith(x)); if (!k) throw new Error(`no tip for: ${e.q.en}`); return EXTRA[k][LANGS.indexOf(lang)]; };
const url = (lang, slug = "") => `${SITE}tips/${lang}/${slug ? `${slug}.html` : ""}`;
const file = (slug) => (slug ? `${slug}.html` : "index.html");

function page({ lang, slug = "", title, desc, body }) {
  const u = UI[lang];
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="#2fbf6a">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url(lang, slug)}">
${LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${url(l, slug)}">`).join("\n")}
<link rel="alternate" hreflang="x-default" href="${url("en", slug)}">
<meta property="og:type" content="${slug ? "article" : "website"}"><meta property="og:site_name" content="GyanRun">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url(lang, slug)}">
<meta property="og:image" content="${SITE}assets/share/gyanrun-share.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../../assets/icons/favicon-32.png" type="image/png">
<link rel="stylesheet" href="../../css/fonts.css">
<link rel="stylesheet" href="../../css/tips.css">
<script src="../../js/lq-platform.js"></script>
<script src="../../js/tips.js" defer></script>
</head>
<body data-copied="${esc(u.copied)}">
<header>
  <a class="brand" href="../../index.html">GyanRun</a>
  <nav class="langs">${LANGS.map((l) => `<a href="../${l}/${file(slug)}" hreflang="${l}" lang="${l}"${l === lang ? ' aria-current="true"' : ""}>${UI[l].name}</a>`).join("")}</nav>
</header>
<main>
${body}
<section class="play"><h2>GyanRun</h2><p>${esc(u.playText)}</p><a class="btn" href="../../jungle-local-preview.html?lang=${lang}">\u25B6 ${esc(u.play)}</a></section>
</main>
<footer><p><a href="../../index.html">${esc(u.home)}</a> \u00b7 <a href="index.html">${esc(u.hub)}</a> \u00b7 <a href="../../privacy.html">${esc(u.privacy)}</a></p><p>${esc(u.made)}</p></footer>
</body>
</html>
`;
}
const cardOf = (t, lang) => `<li><a href="${t.slug}.html"><span class="ic" aria-hidden="true">${t.icon}</span><b>${esc(t[lang][0])}</b><small>${esc(UI[lang].count(t.pick.length))}</small></a></li>`;
const out = new Map();
for (const lang of LANGS) { const u = UI[lang];
  out.set(`tips/${lang}/index.html`, page({ lang, title: u.hubTitle, desc: u.hubDesc, body: `<h1>${esc(u.hub)}</h1>\n<p class="lead">${esc(u.hubIntro)}</p>\n<ul class="topics">\n${TOPICS.map((t) => cardOf(t, lang)).join("\n")}\n</ul>` }));
  for (const t of TOPICS) { const [title, desc, intro] = t[lang];
    const items = t.pick.map((p) => { const e = find(p); return `<article>\n<h2>${esc(e.q[lang])}</h2>\n<p class="a">\u2705 ${esc(e.a[lang][0])}</p>\n<p>${esc(tip(e, lang))}</p>\n<button type="button" class="share" hidden>${esc(u.share)}</button>\n</article>`; });
    out.set(`tips/${lang}/${t.slug}.html`, page({ lang, slug: t.slug, title: `${title} | GyanRun`, desc, body: `<p class="crumb"><a href="index.html">${esc(u.hub)}</a></p>\n<h1><span aria-hidden="true">${t.icon}</span> ${esc(title)}</h1>\n<p class="lead">${esc(intro)}</p>\n${items.join("\n")}\n${t.note ? `<p class="note">${esc(u[t.note])}</p>\n` : ""}<p><button type="button" class="share all" hidden>${esc(u.shareAll)}</button></p>\n<h2 class="more">${esc(u.more)}</h2>\n<ul class="topics">\n${TOPICS.filter((x) => x !== t).map((x) => cardOf(x, lang)).join("\n")}\n</ul>` })); } }
const alt = (slug) => LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${url(l, slug)}"/>`).join("");
out.set("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
<url><loc>${SITE}</loc></url>
<url><loc>${SITE}jungle-local-preview.html</loc></url>
<url><loc>${SITE}privacy.html</loc></url>
${["", ...TOPICS.map((t) => t.slug)].flatMap((s) => LANGS.map((l) => `<url><loc>${url(l, s)}</loc>${alt(s)}</url>`)).join("\n")}
</urlset>
`);
out.set("robots.txt", `User-agent: *\nDisallow: /api/\n\nSitemap: ${SITE}sitemap.xml\n`);

const old = fs.existsSync(path.join(fe, "tips")) ? LANGS.flatMap((l) => fs.existsSync(path.join(fe, "tips", l)) ? fs.readdirSync(path.join(fe, "tips", l)).map((f) => `tips/${l}/${f}`) : []) : [];
const stale = old.filter((f) => !out.has(f));
if (process.argv.includes("--check")) {
  const bad = [...out].filter(([f, s]) => !fs.existsSync(path.join(fe, f)) || fs.readFileSync(path.join(fe, f), "utf8").replace(/\r\n/g, "\n") !== s).map(([f]) => f).concat(stale);
  for (const p of ["index.html", "jungle-local-preview.html"]) { const s = fs.readFileSync(path.join(fe, p), "utf8"); if (!s.includes(`<link rel="canonical" href="${SITE}${p === "index.html" ? "" : p}">`) || !s.includes(`${SITE}assets/share/gyanrun-share.jpg`)) bad.push(`${p} (address of the website, see scripts/site.mjs)`); }
  if (bad.length) { console.error(`out of date, run npm run tips:build:\n  ${bad.join("\n  ")}`); process.exit(1); }
  console.log(`Real Life Hacks pages are up to date (${out.size} files)`);
} else { for (const f of stale) fs.rmSync(path.join(fe, f)); for (const [f, s] of out) { fs.mkdirSync(path.dirname(path.join(fe, f)), { recursive: true }); fs.writeFileSync(path.join(fe, f), s); } console.log(`Real Life Hacks: ${out.size} files written`); }
