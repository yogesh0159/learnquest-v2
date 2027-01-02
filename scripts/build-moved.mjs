// Builds the OLD website (GitHub Pages) after the move: every old address sends the visitor to the new one and hands over the progress saved in the browser
// (frontend/js/game/jungle-run/score-move.js takes it in).     node scripts/build-moved.mjs --out site
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { SITE } from "./site.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."); const i = process.argv.indexOf("--out"); const out = path.resolve(root, i > 0 ? process.argv[i + 1] : "site");
if (/github\.io$/.test(new URL(SITE).hostname)) throw new Error("scripts/site.mjs still names the old address");
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const { inlineScriptHashes, policy, toText } = createRequire(import.meta.url)("../backend/utils/csp.js");
const tips = ["en", "hi", "mr"].flatMap((l) => fs.readdirSync(path.join(root, "frontend", "tips", l)).map((f) => `tips/${l}/${f}`));
const script = `(function () {
  var PLAY = "${SITE}play";
  var to = document.querySelector('link[rel="canonical"]').href, game = document.documentElement.hasAttribute("data-game"), hash = "";
  try { if (game) { var p = JSON.parse(localStorage.getItem("learnquest.jungle.profile.v1") || "null"); if (p && p.games > 0) { var b = new TextEncoder().encode(JSON.stringify(p)), s = ""; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); s = btoa(s).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, ""); if (s.length < 60000) { hash = "#move=" + s; to = PLAY; } } } } catch (e) { hash = ""; }
  var go = function () { location.replace(to + location.search + hash); };
  var off = navigator.serviceWorker && navigator.serviceWorker.getRegistrations ? navigator.serviceWorker.getRegistrations().then(function (r) { return Promise.all(r.map(function (x) { return x.unregister(); })); }) : Promise.resolve();
  Promise.race([off, new Promise(function (r) { setTimeout(r, 800); })]).then(go, go);
})();`;
const page = (to, game) => `<!DOCTYPE html>
<html lang="en"${game ? " data-game" : ""}>
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${toText((({ frameAncestors, ...r }) => r)(policy({ hashes: inlineScriptHashes(`<script>${script}</script>`) })))}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>GyanRun has a new address</title>
<link rel="canonical" href="${to}">
<noscript><meta http-equiv="refresh" content="0; url=${to}"></noscript>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;background:#cfeedd;color:#17321f;font:20px/1.5 system-ui,"Nirmala UI",sans-serif}a{color:#0d6b36;font-weight:700}</style>
</head>
<body><p>GyanRun has a new address · नया पता · नवा पत्ता<br><a href="${to}">${to}</a></p>
<script>${script}</script>
</body>
</html>
`;
const write = (f, to, game) => { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.writeFileSync(path.join(out, f), page(SITE + to, game)); };
write("index.html", "", true);                                    // somebody with progress goes straight to the game, so that it is not lost
 write("jungle-local-preview.html", "play", true); write("privacy.html", "privacy"); write("offline.html", ""); write("404.html", "");
for (const t of tips) write(t, t.replace(/index\.html$/, "").replace(/\.html$/, ""));
fs.writeFileSync(path.join(out, "sw.js"), "// this website moved: remove the saved copies and this helper\nself.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('lq-')) await caches.delete(k); await self.registration.unregister(); })()));\n");
fs.writeFileSync(path.join(out, ".nojekyll"), ""); console.log(`old address: ${tips.length + 5} pages lead to ${SITE}`);
