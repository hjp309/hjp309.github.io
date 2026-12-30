'use strict';
// Run: node --test scripts/test/check-links.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.join(__dirname, '..', 'check-links.js');
function run(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'linkcheck-'));
  for (const [name, body] of Object.entries(files)) {
    const p = path.join(dir, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  const r = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  return r;
}

test('valid links, encoded paths, spaces, fragments, externals pass', () => {
  const r = run({
    'index.html': `<a href="a%20b.html#sec">x</a><a href="sub/p q.html">y</a><a href="#top">t</a>
      <img src="img/pic.png?v=1"><video poster="img/pic.png"><source src="v/clip.mp4"></video>
      <script src="js/a.js"></script><link href="s.css">
      <a href="https://example.com/nope.html">e</a><a href="mailto:a@b.c">m</a>`,
    'a b.html': '<h2 id="sec">s</h2>',
    'sub/p q.html': '<a href="../index.html">home</a>',
    'img/pic.png': '', 'v/clip.mp4': '', 'js/a.js': '', 's.css': 'a{background:url("img/pic.png")}',
  });
  assert.strictEqual(r.status, 0, r.stdout);
});

test('missing targets are reported with exit code 1', () => {
  const r = run({
    'index.html': '<a href="gone.html">g</a><img src="Img/Pic.png"><a href="doc.pdf">d</a><!-- <a href="commented.html"> -->',
    'img/pic.png': '',
  });
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout, /gone\.html/);
  assert.match(r.stdout, /Img\/Pic\.png/); // case mismatch
  assert.match(r.stdout, /doc\.pdf/);
  assert.doesNotMatch(r.stdout, /commented\.html/);
});

test('missing fragment is informational only', () => {
  const r = run({ 'index.html': '<a href="b.html#nope">x</a>', 'b.html': '<p>hi</p>' });
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /b\.html#nope/);
});
