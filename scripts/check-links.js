#!/usr/bin/env node
// Internal-link / local-asset smoke check for the static portfolio.
// Usage: node scripts/check-links.js [rootDir]   (default: repo root)
// Exit code: 0 = no broken local targets, 1 = broken targets found, 2 = usage error.
// No dependencies; requires Node 16+.
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error(`Not a directory: ${root}`);
  process.exit(2);
}

const SKIP_DIRS = new Set(['.git', '.github', 'node_modules']);
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i; // http:, https:, mailto:, tel:, data:, javascript:, //host
const stripComments = (s) => s.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
const lineOf = (text, idx) => text.slice(0, idx).split('\n').length;

// Returns [{ref, line, kind}] for one file.
function extractRefs(file, text) {
  const refs = [];
  const add = (ref, idx, kind) => refs.push({ ref: ref.trim(), line: lineOf(text, idx), kind });
  if (/\.html?$/i.test(file)) {
    const src = stripComments(text);
    let m;
    const attr = /\b(href|src|poster|data-src|data)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    while ((m = attr.exec(src))) add(m[2] ?? m[3], m.index, m[1].toLowerCase());
    const set = /\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    while ((m = set.exec(src))) {
      for (const part of (m[1] ?? m[2]).split(',')) {
        const u = part.trim().split(/\s+/)[0];
        if (u) add(u, m.index, 'srcset');
      }
    }
    const url = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/gi;
    while ((m = url.exec(src))) add(m[1] ?? m[2] ?? m[3], m.index, 'css-url');
  } else if (/\.css$/i.test(file)) {
    const src = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
    let m;
    const url = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/gi;
    while ((m = url.exec(src))) add(m[1] ?? m[2] ?? m[3], m.index, 'css-url');
    const imp = /@import\s+(?:"([^"]*)"|'([^']*)')/gi;
    while ((m = imp.exec(src))) add(m[1] ?? m[2], m.index, 'css-import');
  }
  return refs;
}

const idCache = new Map();
function idsIn(file) {
  if (!idCache.has(file)) {
    const t = fs.readFileSync(file, 'utf8');
    const ids = new Set();
    for (const m of t.matchAll(/\b(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) ids.add(m[1] ?? m[2]);
    idCache.set(file, ids);
  }
  return idCache.get(file);
}

const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
// Case-sensitive existence check (GitHub Pages is case-sensitive even if the dev machine isn't).
function existsExact(p) {
  if (!p.startsWith(root)) return false;
  let cur = root;
  for (const seg of path.relative(root, p).split(path.sep).filter(Boolean)) {
    let names;
    try { names = fs.readdirSync(cur); } catch { return false; }
    if (!names.includes(seg)) return false;
    cur = path.join(cur, seg);
  }
  return true;
}

const files = walk(root).filter((f) => /\.(html?|css)$/i.test(f));
const broken = [];
const brokenAnchors = [];
let checked = 0, external = 0;

for (const file of files) {
  const rel = path.relative(root, file);
  const text = fs.readFileSync(file, 'utf8');
  for (const { ref, line, kind } of extractRefs(file, text)) {
    if (!ref) continue;
    if (EXTERNAL.test(ref)) { external++; continue; }
    const hashAt = ref.indexOf('#');
    const noFrag = hashAt === -1 ? ref : ref.slice(0, hashAt);
    const frag = hashAt === -1 ? '' : safeDecode(ref.slice(hashAt + 1));
    const noQuery = noFrag.split('?')[0];
    checked++;
    let target;
    if (noQuery === '') target = file; // pure fragment -> same document
    else {
      const p = safeDecode(noQuery);
      target = p.startsWith('/') ? path.join(root, p) : path.resolve(path.dirname(file), p);
    }
    if (!existsExact(target)) { broken.push({ rel, line, kind, ref }); continue; }
    if (fs.statSync(target).isDirectory()) {
      const idx = path.join(target, 'index.html');
      if (!fs.existsSync(idx)) { broken.push({ rel, line, kind, ref: `${ref} (directory without index.html)` }); continue; }
      target = idx;
    }
    if (frag && frag !== 'top' && /\.html?$/i.test(target) && kind === 'href' && !idsIn(target).has(frag)) {
      brokenAnchors.push({ rel, line, kind, ref });
    }
  }
}

console.log(`Scanned ${files.length} HTML/CSS files under ${root}`);
console.log(`Local references checked: ${checked}; external/non-file references ignored: ${external}\n`);
console.log(`Missing local targets: ${broken.length}`);
for (const b of broken) console.log(`  ${b.rel}:${b.line}  [${b.kind}]  ${b.ref}`);
console.log(`\nMissing #fragment anchors (target file exists; informational): ${brokenAnchors.length}`);
for (const b of brokenAnchors) console.log(`  ${b.rel}:${b.line}  ${b.ref}`);
process.exit(broken.length ? 1 : 0);
