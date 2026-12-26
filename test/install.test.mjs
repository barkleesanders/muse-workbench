import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
test('installer handles spaces and shell metacharacters, preserves state and unrelated commands', () => {
  const base = mkdtempSync(join(tmpdir(), 'workbench-install-'));
  const prefix = join(base, "prefix with ' quote $dollar"),
    state = join(base, 'private state');
  const run = () =>
    spawnSync('bash', [join(root, 'install.sh'), '--prefix', prefix, '--state', state], {
      encoding: 'utf8',
    });
  assert.equal(run().status, 0);
  const launcher = join(prefix, 'bin/workbench');
  const help = spawnSync(launcher, ['help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Muse Workbench/);
  mkdirSync(state, { recursive: true });
  writeFileSync(join(state, 'sentinel.txt'), 'keep me');
  assert.equal(run().status, 0);
  assert.equal(readFileSync(join(state, 'sentinel.txt'), 'utf8'), 'keep me');
  assert.equal(readdirSync(join(prefix, 'share/muse-workbench-app')).length, 2);
  writeFileSync(launcher, '#!/bin/sh\necho unrelated\n');
  assert.equal(run().status, 1);
  assert.match(readFileSync(launcher, 'utf8'), /unrelated/);
});
test('backup uses a new destination and refuses live state', async (_t) => {
  const base = mkdtempSync(join(tmpdir(), 'workbench-backup-')),
    state = join(base, 'state'),
    dest = join(base, 'backup');
  mkdirSync(state);
  writeFileSync(join(state, 'hello'), 'world');
  const run = (target = dest) =>
    spawnSync(process.execPath, [join(root, 'src/cli.mjs'), 'backup', target, '--state', state], {
      encoding: 'utf8',
    });
  writeFileSync(join(state, 'server.lock'), JSON.stringify({ pid: process.pid }));
  assert.equal(run().status, 1);
  const unlock = spawnSync(
    process.execPath,
    [join(root, 'src/cli.mjs'), 'unlock', '--state', state],
    { encoding: 'utf8' },
  );
  assert.equal(unlock.status, 1);
  unlinkSync(join(state, 'server.lock'));
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(readFileSync(join(dest, 'hello'), 'utf8'), 'world');
  assert.equal(statSync(dest).mode & 0o777, 0o700);
  writeFileSync(join(state, 'hello'), 'changed');
  writeFileSync(join(state, 'extra'), 'new');
  assert.equal(run().status, 1);
  assert.equal(readFileSync(join(dest, 'hello'), 'utf8'), 'world');
  assert.deepEqual(readdirSync(dest), ['hello']);
  assert.equal(statSync(dest).mode & 0o777, 0o700);
  const existing = join(base, 'existing');
  mkdirSync(existing, { mode: 0o755 });
  writeFileSync(join(existing, 'mine'), 'untouched');
  const existingMode = statSync(existing).mode & 0o777;
  assert.equal(run(existing).status, 1);
  assert.deepEqual(readdirSync(existing), ['mine']);
  assert.equal(readFileSync(join(existing, 'mine'), 'utf8'), 'untouched');
  assert.equal(statSync(existing).mode & 0o777, existingMode);
  assert.equal(run(join(state, 'nested')).status, 1);
  assert.deepEqual(readdirSync(state).sort(), ['extra', 'hello']);
});

test('backup keeps symlinks, including one with a missing target', () => {
  const base = mkdtempSync(join(tmpdir(), 'workbench-backup-links-')),
    state = join(base, 'state'),
    dest = join(base, 'backup');
  mkdirSync(state);
  writeFileSync(join(state, 'target'), 'world');
  symlinkSync('target', join(state, 'relative'));
  symlinkSync(join(base, 'missing'), join(state, 'dangling'));
  const result = spawnSync(
    process.execPath,
    [join(root, 'src/cli.mjs'), 'backup', dest, '--state', state],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readlinkSync(join(dest, 'relative')), join(state, 'target'));
  assert.equal(readlinkSync(join(dest, 'dangling')), join(base, 'missing'));
});
