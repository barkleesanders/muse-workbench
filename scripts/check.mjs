import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const walk = (dir) =>
  readdirSync(dir)
    .filter((n) => !['.git', 'node_modules', 'test-results'].includes(n))
    .flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
const files = walk(root);
for (const file of files.filter((f) => /\.(mjs|js)$/.test(f)))
  assert.equal(spawnSync(process.execPath, ['--check', file]).status, 0, file);
for (const file of files.filter((f) => /\.html$/.test(f))) {
  const html = readFileSync(file, 'utf8');
  for (const match of html.matchAll(/(?:href|src)="([^"#]+)(?:#[^"]*)?"/g)) {
    const link = match[1];
    if (/^(https?:|data:)/.test(link) || file.includes('/public/')) continue;
    assert.ok(existsSync(resolve(dirname(file), link.split('#')[0])), `${file} → ${link}`);
  }
}
const mag = readFileSync(join(root, 'magazine.html'), 'utf8');
assert.equal((mag.match(/class="spread /g) || []).length, 10);
assert.ok(
  mag.indexOf('<body>') < mag.indexOf('<script>') &&
    mag.indexOf('<script>') < mag.indexOf('<style>'),
);
assert.ok(mag.includes('@media print'));
const catalog = JSON.parse(readFileSync(join(root, 'evidence/catalog.json')));
assert.equal(catalog.artifacts.length, 35);
const { version } = JSON.parse(readFileSync(join(root, 'package.json')));
const readme = readFileSync(join(root, 'README.md'), 'utf8');
const pinned = [...readme.matchAll(/(?:\/v|muse-workbench-|\[v)(\d+\.\d+\.\d+)/g)].map((m) => m[1]);
assert.ok(pinned.length > 0, 'README names no release version');
for (const found of pinned) assert.equal(found, version, `README release ${found} != ${version}`);
const forbidden = [
  /-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/,
  /\/Users\/[a-z][a-z0-9_-]+\//i,
  /CF-Access-Client-Secret\s*[:=]\s*["']?[a-z0-9]{20}/i,
];
for (const file of files) {
  const body = readFileSync(file, 'utf8');
  for (const pattern of forbidden)
    assert.ok(!pattern.test(body), `Private material matched in ${file}`);
}
console.log(
  `Checked syntax, document links, magazine structure, evidence count, and private-material patterns across ${files.length} files.`,
);
