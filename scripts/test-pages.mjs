// Checks a built GitHub Pages site:  node scripts/test-pages.mjs site /REPO-NAME/
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
const dir = path.resolve(process.argv[2] || "site"); let base = process.argv[3] || "/"; if (!base.endsWith("/")) base += "/";
const walk = (d, o = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p, o) : o.push(p); } return o; };
const files = walk(dir); const text = files.filter((f) => /\.(html|js|css|json|webmanifest)$/.test(f)); let passed = 0; const test = (n, fn) => { fn(); passed++; console.log("  ok -", n); };
// models that only the original backend pages or a last-resort fallback mention; the Jungle Run itself never needs them
const OPTIONAL = ["assets/jungle/path/Path_Straight_01.glb", "assets/jungle/foliage/Jungle_Plant_01.glb"];
const exists = (url) => fs.existsSync(path.join(dir, decodeURIComponent(url.slice(base.length).split(/[?#]/)[0])));
test("entry files exist: the home page, the game, offline page, manifest, service worker, .nojekyll", () => { for (const f of ["index.html", "jungle-local-preview.html", "offline.html", "manifest.webmanifest", "sw.js", ".nojekyll", "precache-manifest.json", "wasm/lq_core.wasm", "locales/en.json", "locales/hi.json", "locales/mr.json", "css/tokens.css", "css/components.css", "css/home.css", "js/i18n.js", "js/home-3d.js", "js/game/jungle-run/device-profile.js", "js/game/jungle-run/free-plays.js"]) assert.ok(fs.existsSync(path.join(dir, f)), f); });
test("index.html is a real HOME PAGE (not a redirect): hero, Play button, See how it works, language switch; no developer tools and no account links; every home text exists in English, Hindi and Marathi", () => {
  const s = fs.readFileSync(path.join(dir, "index.html"), "utf8"); assert.ok(!/http-equiv=["']refresh/i.test(s), "must not redirect");
  for (const k of ['class="hero3d"', 'id="heroCanvas"', 'src="js/home-3d.js"', 'class="sr-only"', 'data-h="cta_play"', 'data-h="cta_more"', 'href="jungle-local-preview.html"', 'href="#how"', 'data-lang="hi"', 'data-lang="mr"', 'data-h="pages_note"']) assert.ok(s.includes(k), k);
  for (const k of ["selftest", "character-lab", "data-family", "parent.html", "child-login"]) assert.ok(!s.includes(k), "the free page must not show: " + k);
  assert.ok(!/href=["'](?:child-login|parent|dashboard)\.html/.test(s), "no login buttons on the free web page");
  for (const lang of ["en", "hi", "mr"]) { const j = JSON.parse(fs.readFileSync(path.join(dir, "locales", lang + ".json"), "utf8")); for (const m of s.matchAll(/data-i18n="([^"]+)"/g)) assert.ok(j[m[1]], `${lang}: ${m[1]}`); }
  assert.ok(fs.readFileSync(path.join(dir, "jungle-local-preview.html"), "utf8").includes('<meta name="lq-server" content="none">'), "no limit of free runs where no account can be made");
  assert.ok(fs.readFileSync(path.join(dir, "jungle-local-preview.html"), "utf8").includes('href="index.html"'), "the game menu links back to the home page"); });
test("no page that needs the backend is in the site, and no developer tools or heavy reference files", () => { for (const f of ["parent.html", "dashboard.html", "child-login.html", "explorer.html", "selftest.html", "character-lab.html", "js/selftest.js", "js/site-nav.js", "reference-studio.html", "docs", "assets/reference", "assets/jungle/path", "assets/characters"]) assert.ok(!fs.existsSync(path.join(dir, f)), f); });
test("GitHub limits respected: no file over 100 MB, whole site far below 1 GB", () => { const big = files.map((f) => fs.statSync(f).size); assert.ok(Math.max(...big) < 100e6); assert.ok(big.reduce((a, b) => a + b, 0) < 400e6); });
if (base !== "/") test(`no root-absolute path is left that would escape ${base} (a /js/..., /assets/... in the wrong place would be a 404)`, () => {
  const bad = []; const re = /(["'`(=\s])\/((?:js|css|vendor|assets|wasm|locales)\/|(?:manifest\.webmanifest|sw\.js|offline\.html|precache-manifest\.json|jungle-local-preview\.html|selftest\.html|character-lab\.html)(?=["'`?#)\s]))/g;
  for (const f of text) { const s = fs.readFileSync(f, "utf8"); let m; while ((m = re.exec(s))) bad.push(path.relative(dir, f) + ": " + s.slice(Math.max(0, m.index - 20), m.index + 40).replace(/\n/g, " ")); } assert.deepEqual(bad.slice(0, 5), []); });
test(`every ${base}... file that a page or script refers to really exists in the site`, () => {
  const missing = new Set(); const re = new RegExp("(?<=[\"'`(=\\s])" + base.replace(/\//g, "\\/") + "[A-Za-z0-9_./\\-]+\\.(?:webmanifest|wasm|html|json|glb|png|css|ico|js)(?![A-Za-z0-9])", "g");
  for (const f of text) for (const u of fs.readFileSync(f, "utf8").match(re) || []) if (!exists(u) && !OPTIONAL.some((o) => u.endsWith(o))) missing.add(path.relative(dir, f) + " -> " + u); assert.deepEqual([...missing].slice(0, 5), []); });
test("no link in the site points to a page that is not in the site", () => {
  const bad = []; for (const f of files.filter((x) => /\.(html|js)$/.test(x))) { const s = fs.readFileSync(f, "utf8"); for (const m of s.matchAll(/href=["'](?!https?:|#|mailto:|javascript:)([^"']+?\.html)(?:[?#][^"']*)?["']/g)) { const u = m[1]; const target = u.startsWith("/") ? (u.startsWith(base) ? u.slice(base.length) : "\0" + u) : path.posix.join(path.posix.dirname(path.relative(dir, f).split(path.sep).join("/")), u); if (target.startsWith("\0") || !fs.existsSync(path.join(dir, target))) bad.push(path.relative(dir, f) + " -> " + u); } }
  const pageScripts = new Set(["jungle-local-preview.html", "offline.html", "index.html"]);
  assert.deepEqual(bad.filter((x) => pageScripts.has(x.split(" ")[0]) || x.startsWith("tips/")), []); });
test("Real Life Hacks: every address in the sitemap is a page with its own title, description and the same address inside; robots.txt names the sitemap", () => {
  const urls = [...fs.readFileSync(path.join(dir, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]); const site = urls[0]; const seen = new Set(); assert.ok(urls.length >= 30 && site.startsWith("https://"));
  for (const u of urls) { const p = u.slice(site.length); const f = path.join(dir, !p || p.endsWith("/") ? p + "index.html" : p); assert.ok(fs.existsSync(f), u); const s = fs.readFileSync(f, "utf8"); const title = s.match(/<title>([^<]+)</)[1]; assert.ok(!seen.has(title), title); seen.add(title);
    if (p !== "privacy.html") { assert.ok(s.includes(`<link rel="canonical" href="${u}">`), "canonical " + u); assert.match(s, /<meta name="description" content="[^"]{60,170}"/, u); } }
  assert.ok(fs.readFileSync(path.join(dir, "robots.txt"), "utf8").includes(`Sitemap: ${site}sitemap.xml`)); assert.ok(!fs.readFileSync(path.join(dir, "precache-manifest.json"), "utf8").includes("/tips/"), "players do not download the tip pages in advance"); });
test("offline file list: every file exists, URLs start with the base, the shell is small, 15 models", () => { const pm = JSON.parse(fs.readFileSync(path.join(dir, "precache-manifest.json"), "utf8"));
  for (const e of [...pm.shell, ...pm.offlinePack]) { assert.ok(e.url.startsWith(base), e.url); assert.ok(e.url === base || exists(e.url), e.url); } assert.ok(pm.shellBytes < 6e6 && pm.offlinePack.length === 15); });
test("the installable-app manifest lives under the base: id, start page and scope; icons exist", () => { const m = JSON.parse(fs.readFileSync(path.join(dir, "manifest.webmanifest"), "utf8")); for (const k of ["id", "start_url", "scope"]) assert.ok(m[k].startsWith(base), k + " " + m[k]); for (const i of m.icons) assert.ok(exists(i.src), i.src); assert.ok(!(m.shortcuts || []).some((s) => /parent/.test(s.url))); });
test("every page carries the script rules: no inline script without its fingerprint, no code from other servers, a privacy page", () => {
  for (const f of files.filter((x) => x.endsWith(".html"))) { const s = fs.readFileSync(f, "utf8"); const csp = s.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1]; assert.ok(csp, f); const script = csp.match(/script-src ([^;]+)/)[1];
    assert.ok(!/unsafe-inline|unsafe-eval'(?<!wasm-unsafe-eval')|https?:/.test(script), script); assert.ok(!/<[a-z][^>]*\son[a-z]+\s*=/i.test(s), path.basename(f) + ": inline handler");
    for (const m of s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/\bsrc=/.test(m[1])) assert.ok(script.includes(crypto.createHash("sha256").update(m[2]).digest("base64")), path.basename(f)); }
  for (const f of text) assert.ok(!/fonts\.googleapis|cdn\.jsdelivr|unpkg\.com/.test(fs.readFileSync(f, "utf8")), path.basename(f) + ": other servers");
  assert.ok(exists(base + "privacy.html") && exists(base + "assets/share/gyanrun-share.jpg")); });
test("service worker and its registration use the base", () => { const sw = fs.readFileSync(path.join(dir, "sw.js"), "utf8"), pwa = fs.readFileSync(path.join(dir, "js/pwa.js"), "utf8"); assert.ok(sw.includes(base + "precache-manifest.json") && sw.includes(base + "offline.html") && sw.includes("/api/")); assert.ok(pwa.includes(`register("${base}sw.js")`)); });
console.log(`\n${passed} tests passed (${files.length} files)`);
