import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/engine.mjs';
import { Store } from '../src/store.mjs';

test('provider account denial is surfaced promptly and its process is stopped', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'workbench-denial-'));
  const executable = join(dir, 'denied-provider');
  const event = {
    payload_type: 'task.lifecycle.status',
    payload: { event: { details: { facets: [{ http_status: 402 }] } } },
  };
  writeFileSync(
    executable,
    `#!${process.execPath}\nprocess.on('SIGTERM', () => { console.log(JSON.stringify({payload_type:'run.terminal.failed',payload:{terminal:'failed'}})); process.exit(1); });\nconsole.log(${JSON.stringify(JSON.stringify(event))});setInterval(()=>{},1000);\n`,
    { mode: 0o700 },
  );
  const store = new Store(join(dir, 'state'));
  const engine = new Engine(store, { muse: executable, timeoutMs: 15000 });
  t.after(async () => {
    await engine.close();
    store.close();
  });
  const bot = engine.bot({ name: 'Denied', provider: 'muse' });
  const chat = engine.chat({ botId: bot.id });
  const task = engine.task({ chatId: chat.id, prompt: 'Do work' });
  const start = Date.now();
  engine.tick();
  await engine.running.get(task.id).promise;
  assert.equal(task.status, 'failed');
  assert.match(task.error, /HTTP 402/);
  assert.ok(task.providerEvents.some((e) => e.type === 'run.terminal.failed'));
  assert.ok(Date.now() - start < 5000);
});

test('real official Muse CLI echo emits a completed result through the adapter', {
  skip: !process.env.WORKBENCH_TEST_MUSE,
}, async (t) => {
  const store = new Store(mkdtempSync(join(tmpdir(), 'workbench-real-muse-')));
  const engine = new Engine(store, { muse: process.env.WORKBENCH_TEST_MUSE, timeoutMs: 20000 });
  t.after(async () => {
    await engine.close();
    store.close();
  });
  const bot = engine.bot({ name: 'CLI integration', provider: 'muse-echo' });
  const chat = engine.chat({ botId: bot.id });
  const task = engine.task({ chatId: chat.id, prompt: 'muse-workbench-integration-probe' });
  engine.tick();
  await engine.running.get(task.id).promise;
  assert.equal(task.status, 'completed', task.error);
  assert.match(task.output, /muse-workbench-integration-probe/);
  assert.ok(task.providerEvents.some((e) => e.type === 'run.terminal.completed'));
});
