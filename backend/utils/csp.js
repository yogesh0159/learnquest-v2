// Content-Security-Policy: the browser runs only scripts that belong to LearnQuest.
// The pages contain small inline scripts; instead of allowing every inline script ('unsafe-inline'), exactly these are allowed by their
// SHA-256 fingerprint, read from the HTML files when the server starts (and by scripts/build-pages.mjs for the static website).
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

function inlineScriptHashes(html) {
  const hashes = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi)) {
    if (/\bsrc\s*=/i.test(m[1]) || !m[2].trim()) continue;
    hashes.push(`'sha256-${crypto.createHash("sha256").update(m[2].replace(/\r\n/g, "\n")).digest("base64")}'`);
  }
  return hashes;
}
function hashesOfFolder(dir) {
  const all = new Set();
  for (const file of fs.readdirSync(dir)) if (file.endsWith(".html")) for (const h of inlineScriptHashes(fs.readFileSync(path.join(dir, file), "utf8"))) all.add(h);
  return [...all];
}
/** The policy as an object for helmet; `connect` = extra addresses the pages may talk to. */
function policy({ hashes = [], connect = [] } = {}) {
  return {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
    // 'wasm-unsafe-eval' only allows compiling WebAssembly (not eval()).
    scriptSrc: ["'self'", "'wasm-unsafe-eval'", ...hashes],
    scriptSrcAttr: ["'none'"],                                       // no onclick="..." in the HTML
    styleSrc: ["'self'", "'unsafe-inline'"],                         // style="..." is used by the pages; it cannot run code
    imgSrc: ["'self'", "data:", "blob:"],
    // blob:/data: let three.js read the textures inside the 3D models; without them the models are plain white.
    connectSrc: ["'self'", "blob:", "data:", ...connect],
    fontSrc: ["'self'", "data:"],
    mediaSrc: ["'self'", "data:", "blob:"],
    workerSrc: ["'self'", "blob:"],
    manifestSrc: ["'self'"],
    objectSrc: ["'none'"],
  };
}
const toText = (p) => Object.entries(p).map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())} ${v.join(" ")}`).join("; ");
module.exports = { inlineScriptHashes, hashesOfFolder, policy, toText };
