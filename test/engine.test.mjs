import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Engine } from '../src/engine.mjs';
import { Store } from '../src/store.mjs';

const setup = (t, options = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'workbench-test-'));
  const store = new Store(dir),
    engine = new Engine(store, options);
  t.after(async () => {
    await engine.close();
    store.close();
  });
  const bot = engine.bot({ name: 'Research', provider: 'echo' });
  const chat = engine.chat({ botId: bot.id, title: 'Project' });
  return { dir, store, engine, bot, chat };
};
const waitFor = async (predicate) => {
  for (let i = 0; i < 300; i++) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('Timed out');
};

test('queue survives reopen and completed outputs persist', async (t) => {
  const { dir, store, engine, chat } = setup(t);
  const task = engine.task({ chatId: chat.id, prompt: 'First result' });
  assert.equal(JSON.parse(readFileSync(join(dir, 'state.json'))).tasks[0].status, 'queued');
  engine.tick();
  await waitFor(() => task.status === 'completed');
  await engine.close();
  store.close();
  const reopened = new Store(dir);
  t.after(() => reopened.close());
  assert.equal(reopened.data.tasks[0].status, 'completed');
  assert.match(reopened.data.tasks[0].output, /First result/);
});
test('concurrency bounded globally and serialized within each bot workspace', async (t) => {
  const { engine, chat } = setup(t, { echoDelay: 1000 });
  const b = engine.bot({ name: 'Writer', provider: 'echo' }),
    c = engine.chat({ botId: b.id });
  const a1 = engine.task({ chatId: chat.id, prompt: 'one' }),
    a2 = engine.task({ chatId: chat.id, prompt: 'two' }),
    b1 = engine.task({ chatId: c.id, prompt: 'three' });
  engine.tick();
  assert.equal(a1.status, 'running');
  assert.equal(a2.status, 'queued');
  assert.equal(b1.status, 'running');
  assert.equal(engine.running.size, 2);
  engine.cancel(a1.id);
  await waitFor(() => a2.status === 'running');
  assert.equal(a1.status, 'cancelled');
});
test('separate chat history and explicit child context, bounded depth, recursive cancel', async (t) => {
  const { engine, store, chat, bot } = setup(t);
  const p = engine.task({ chatId: chat.id, prompt: 'Parent context' });
  const c = engine.task({ chatId: chat.id, parentId: p.id, prompt: 'Child' });
  const g = engine.task({ chatId: chat.id, parentId: c.id, prompt: 'Grandchild' });
  assert.throws(
    () => engine.task({ chatId: chat.id, parentId: g.id, prompt: 'Too deep' }),
    /depth/,
  );
  const another = engine.chat({ botId: bot.id });
  p.status = 'completed';
  p.output = 'Private result';
  const separate = engine.task({ chatId: another.id, prompt: 'Other chat' });
  assert.doesNotMatch(engine.promptFor(separate, bot), /Private result/);
  assert.match(engine.promptFor(c, bot), /Parent context/);
  engine.cancel(p.id);
  assert.equal(c.status, 'cancelled');
  assert.equal(g.status, 'cancelled');
  assert.equal(store.data.tasks.length, 4);
});
test('missed intervals coalesce to latest and deduplicate across repeated ticks', (t) => {
  const { engine, store, chat } = setup(t, { echoDelay: 1000 });
  const row = engine.schedule({
    chatId: chat.id,
    prompt: 'Scheduled',
    intervalSeconds: 60,
    nextAt: 60000,
  });
  engine.tick(245000);
  engine.tick(245000);
  assert.equal(store.data.tasks.length, 1);
  assert.equal(store.data.tasks[0].nominalAt, 240000);
  assert.equal(row.nextAt, 300000);
  engine.toggleSchedule(row.id, false);
  engine.tick(600000);
  assert.equal(store.data.tasks.length, 1);
  assert.throws(
    () => engine.schedule({ chatId: chat.id, prompt: 'x', intervalSeconds: 0 }),
    /Interval/,
  );
});
test('store rejects a concurrent owner, marks uncertain work interrupted, refuses possible live orphans', (t) => {
  const { engine, store, dir, chat } = setup(t);
  assert.throws(() => new Store(dir), /locked/);
  const task = engine.task({ chatId: chat.id, prompt: 'Crash test' });
  task.status = 'running';
  store.save();
  store.close();
  const recovered = new Store(dir);
  assert.equal(recovered.data.tasks[0].status, 'interrupted');
  recovered.close();
  const data = JSON.parse(readFileSync(join(dir, 'state.json')));
  data.tasks[0].status = 'running';
  data.tasks[0].pid = process.pid;
  writeFileSync(join(dir, 'state.json'), JSON.stringify(data));
  assert.throws(() => new Store(dir), /Possible orphan/);
  assert.equal(existsSync(join(dir, 'server.lock')), false);
});
test('missing provider executable ends failed rather than completed', async (t) => {
  const { engine, chat, bot } = setup(t, { muse: '/definitely/missing/muse' });
  bot.provider = 'muse';
  const task = engine.task({ chatId: chat.id, prompt: 'Run' });
  engine.tick();
  await waitFor(() => task.status === 'failed');
  assert.match(task.error, /Could not start Muse/);
});
