import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { startServer } from '../src/server.mjs';

test('HTTP API covers UI flow, rejects CSRF and rebinding, and preserves text payloads', async (t) => {
  const app = await startServer({ dir: mkdtempSync(join(tmpdir(), 'workbench-http-')), port: 0 });
  t.after(() => app.close());
  const request = async (path, body, headers = {}) =>
    fetch(app.url + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-Workbench': '1', ...headers },
      body: body && JSON.stringify(body),
    });
  assert.equal((await request('/api/health')).status, 200);
  const badHostStatus = await new Promise((resolve, reject) => {
    const req = httpRequest(
      `${app.url}/api/state`,
      { headers: { Host: 'attacker.example' } },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    req.on('error', reject);
    req.end();
  });
  assert.equal(badHostStatus, 403);
  assert.equal(
    (
      await request(
        '/api/bots',
        { name: 'bad', provider: 'echo' },
        { Origin: 'https://attacker.example' },
      )
    ).status,
    403,
  );
  assert.equal(
    (await request('/api/bots', { name: 'bad', provider: 'echo' }, { 'X-Workbench': '' })).status,
    403,
  );
  const bot = await (
    await request('/api/bots', { name: '<script>test</script>', provider: 'echo' })
  ).json();
  const chat = await (await request('/api/chats', { botId: bot.id, title: 'First' })).json();
  const task = await (await request('/api/tasks', { chatId: chat.id, prompt: 'hello' })).json();
  assert.equal(task.status, 'queued');
  await new Promise((r) => setTimeout(r, 180));
  const state = await (await request('/api/state')).json();
  assert.equal(state.tasks[0].status, 'completed');
  assert.equal(state.bots[0].name, '<script>test</script>');
  assert.equal((await request('/api/tasks/retry', { id: task.id })).status, 400);
  for (const page of [
    '/',
    '/app.js',
    '/style.css',
    '/magazine.html',
    '/docs/field-guide.html',
    '/evidence/catalog.json',
    '/README.md',
  ])
    assert.equal((await request(page)).status, 200, page);
  assert.equal((await request('/../../etc/passwd')).status, 404);
});
