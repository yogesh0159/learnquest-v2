// Moves the website to another address:   node scripts/set-domain.mjs https://gyanrun.com/
// Changes the address in scripts/site.mjs, the home page and the game page; then run: npm run tips:build && npm run pwa:build
// (the GitHub workflow reads the folder of the website from the same address, so nothing else has to be changed)
import fs from "node:fs";
import { SITE } from "./site.mjs";
const next = new URL(process.argv[2] || "").href; if (!next.startsWith("https://") || !next.endsWith("/")) throw new Error("write it like https://gyanrun.com/");
for (const f of ["scripts/site.mjs", "frontend/index.html", "frontend/jungle-local-preview.html"]) { const u = new URL(`../${f}`, import.meta.url); const s = fs.readFileSync(u, "utf8"); if (!s.includes(SITE)) throw new Error(`${f}: ${SITE} not found`); fs.writeFileSync(u, s.replaceAll(SITE, next)); }
console.log(`${SITE} -> ${next}`);
