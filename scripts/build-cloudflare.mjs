// Builds the website for Cloudflare Pages (free):   npm run cloudflare:build   -> folder site/
// The same website as build-pages.mjs, plus what Cloudflare needs:
//   - addresses without ".html" (Cloudflare redirects /x.html to /x, and an installed game may not open a redirected page while offline);  the game itself is /play
//   - _headers (security rules a static website cannot set on GitHub), _redirects (old addresses), 404.html (otherwise a missing file would show the home page)
// Dashboard settings: build command "npm ci --omit=dev --ignore-scripts && npm run cloudflare:build", output folder "site".  The name of the project gives the address: https://<name>.pages.dev
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { SITE as COMMITTED } from "./site.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."); const out = path.resolve(root, process.argv[2] || "site");
const SITE = process.env.SITE_URL || (new URL(COMMITTED).pathname === "/" ? COMMITTED : "https://gyanrun.pages.dev/");      // the address written into the pages for search engines and WhatsApp
const r = spawnSync(process.execPath, [path.join(root, "scripts", "build-pages.mjs"), "--base", "/", "--out", out], { stdio: "inherit" }); if (r.status) process.exit(r.status);

const GAME = "jungle-local-preview.html"; fs.renameSync(path.join(out, GAME), path.join(out, "play.html"));
const walk = (d, o = []) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p, o) : o.push(p); } return o; };
const rel = (f) => path.relative(out, f).split(path.sep).join("/"); const sha = (b) => crypto.createHash("sha1").update(b).digest("hex").slice(0, 12);
const pages = new Set(walk(out).map(rel).filter((f) => f.endsWith(".html")));                 // play.html, offline.html, privacy.html, tips/hi/first-aid.html ...
/** "tips/hi/index.html" -> "tips/hi/", "play.html" -> "play" */
const clean = (link) => { const m = link.match(/^([^?#]*?)([^/?#]+)\.html([?#].*)?$/); if (!m) return link; const [, dir, name, tail = ""] = m; return name === "index" ? `${dir || "./"}${tail}` : `${dir}${name}${tail}`; };
for (const f of walk(out).filter((x) => /\.(html|xml|webmanifest|txt)$/.test(x) || /^(sw\.js|js\/(pwa|lq-platform|jungle-local-preview|home-3d|tips)\.js|js\/game\/jungle-run\/[^/]+\.js)$/.test(rel(x)))) {
  let s = fs.readFileSync(f, "utf8").replaceAll(COMMITTED, SITE).replaceAll(GAME, "play.html");
  if (f.endsWith(".html")) s = s.replace(/((?:href|content)=")(?!mailto:)([^"]+\.html(?:[?#][^"]*)?)(")/g, (m, a, link, z) => (/^https?:/.test(link) && !link.startsWith(SITE) ? m : a + clean(link) + z));
  else if (f.endsWith(".xml")) s = s.replace(/(<loc>|href=")([^<"]+\.html)/g, (m, a, link) => a + clean(link));
  else s = s.replace(/(["'`])(\/?)(play|offline|privacy|index)\.html(?=["'`?#])/g, (m, q, slash, name) => q + (name === "index" ? slash || "./" : slash + name));
  fs.writeFileSync(f, s); }

fs.writeFileSync(path.join(out, "404.html"), fs.readFileSync(path.join(out, "offline.html"), "utf8").replace(/<title>[^<]*<\/title>/, "<title>GyanRun - page not found</title>\n<meta name=\"robots\" content=\"noindex\">").replace(/<h1>[\s\S]*?<\/h1>\s*<p>[\s\S]*?<\/p>/, "<h1>This page does not exist</h1><p>यह पेज नहीं मिला · हे पेज सापडले नाही</p>").replace(/\s*<a href="">[^<]*<\/a>/, '').replace(/<p dir="auto"[^>]*>[^<]*<\/p>/, ""));
fs.writeFileSync(path.join(out, "_redirects"), "/jungle-local-preview /play 301\n/jungle-local-preview.html /play 301\n/learnquest-v2/* /:splat 301\n");
const { inlineScriptHashes, policy, toText } = createRequire(import.meta.url)("../backend/utils/csp.js"); const { scriptSrc, ...rest } = policy();       // the rules for scripts stand in every page (with the fingerprints of its own scripts)
fs.writeFileSync(path.join(out, "_headers"), `/*
  Content-Security-Policy: ${toText(rest).replace(/default-src 'self'; /, "")}
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Strict-Transport-Security: max-age=31536000
  Cross-Origin-Opener-Policy: same-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), browsing-topics=()
/assets/jungle/runtime/*
  Cache-Control: public, max-age=86400
/assets/fonts/*
  Cache-Control: public, max-age=2592000
https://:version.:project.pages.dev/*
  X-Robots-Tag: noindex
`);

// an address may have changed inside a script of a page: new fingerprints
for (const f of walk(out).filter((x) => x.endsWith(".html"))) { const s = fs.readFileSync(f, "utf8"); fs.writeFileSync(f, s.replace(/script-src [^;"]*/, `script-src ${policy({ hashes: inlineScriptHashes(s) }).scriptSrc.join(" ")}`)); }
// the list of offline files has to name the new addresses
{ const f = path.join(out, "precache-manifest.json"); const m = JSON.parse(fs.readFileSync(f, "utf8")); const seen = new Set();
  m.shell = m.shell.map((e) => { const file = e.url === "/" ? "index.html" : e.url.slice(1).replace(GAME, "play.html"); const b = fs.readFileSync(path.join(out, file)); return { url: file === "index.html" ? "/" : pages.has(file) ? "/" + clean(file) : e.url, hash: sha(b), bytes: b.length }; }).filter((e) => !seen.has(e.url) && seen.add(e.url));
  m.version = sha(m.shell.map((e) => e.url + e.hash).join("|")); m.shellBytes = m.shell.reduce((n, e) => n + e.bytes, 0); fs.writeFileSync(f, JSON.stringify(m, null, 1) + "\n"); }

// what would go wrong on Cloudflare stops the build
const bad = []; for (const f of walk(out)) { const bytes = fs.readFileSync(f); if (bytes.length > 25 * 1024 * 1024) bad.push(`${rel(f)} is larger than 25 MB`); if (!/\.(html|xml|webmanifest)$|sw\.js$|precache-manifest\.json$/.test(f)) continue; const s = bytes.toString("utf8"); for (const x of s.matchAll(/["'(>]((?!https?:\/\/schema)[^"'()<>\s]*\.html)\b/g)) bad.push(`${rel(f)}: ${x[1]}`); if (s.includes("jungle-local-preview\"")) bad.push(`${rel(f)}: old address`); }
for (const p of pages) { const f = path.join(out, p); const dir = path.posix.dirname("/" + p); for (const m of fs.readFileSync(f, "utf8").matchAll(/<a [^>]*href="(?!https?:|mailto:|#)([^"#?]*)/g)) { let t = path.posix.join(m[1].startsWith("/") ? "/" : dir, m[1] || "."); if (m[1].endsWith("/") || !m[1]) t += t.endsWith("/") ? "index" : "/index"; else if (m[1] === "." || m[1] === "..") t += "/index"; const g = path.join(out, t + ".html"); if (m[1] && !fs.existsSync(g)) bad.push(`${p}: link to ${m[1]} leads nowhere`); } }
if (bad.length) { console.error("Cloudflare build:\n  " + [...new Set(bad)].slice(0, 20).join("\n  ")); process.exit(1); }
console.log(`site/ is ready for Cloudflare Pages: ${walk(out).length} files, the game is ${new URL("/play", SITE).href}`);
