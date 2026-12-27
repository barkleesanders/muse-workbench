import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Engine } from './engine.mjs';
import { Store } from './store.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const pages = new Map([
  ['/', ['public/index.html', 'text/html']],
  ['/app.js', ['public/app.js', 'text/javascript']],
  ['/style.css', ['public/style.css', 'text/css']],
  ['/magazine.html', ['magazine.html', 'text/html']],
  ['/docs/field-guide.html', ['docs/field-guide.html', 'text/html']],
  ['/docs/model-registry.html', ['docs/model-registry.html', 'text/html']],
  ['/evidence/catalog.json', ['evidence/catalog.json', 'application/json']],
  ['/evidence/model-registry.json', ['evidence/model-registry.json', 'application/json']],
  ['/README.md', ['README.md', 'text/plain']],
]);
export async function startServer({ dir, port = 8787, ...options }) {
  const store = new Store(dir);
  const engine = new Engine(store, options);
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    const send = (code, value) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(value));
    };
    const hosts = [`127.0.0.1:${server.address().port}`, `localhost:${server.address().port}`];
    if (!hosts.includes(req.headers.host)) {
      send(403, { error: 'Loopback Host required' });
      return;
    }
    if (req.headers.origin && !hosts.map((h) => `http://${h}`).includes(req.headers.origin)) {
      send(403, { error: 'Same-origin requests required' });
      return;
    }
    const path = new URL(req.url, 'http://localhost').pathname;
    try {
      if (req.method === 'GET' && path === '/api/state') {
        send(200, {
          ...store.data,
          runtime: {
            concurrency: engine.limit,
            running: engine.running.size,
            stateDirectory: store.dir,
          },
        });
        return;
      }
      if (req.method === 'GET' && path === '/api/health') {
        send(200, { ok: true, version });
        return;
      }
      if (req.method === 'GET' && pages.has(path)) {
        const [file, type] = pages.get(path);
        res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
        res.end(readFileSync(root + file));
        return;
      }
      if (req.method !== 'POST') {
        send(404, { error: 'Unknown route' });
        return;
      }
      if (
        req.headers['x-workbench'] !== '1' ||
        req.headers['content-type']?.split(';')[0] !== 'application/json'
      ) {
        send(403, { error: 'JSON and X-Workbench: 1 required' });
        return;
      }
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 100000) {
          send(413, { error: 'Request too large' });
          return;
        }
      }
      const input = JSON.parse(body || '{}');
      if (!input || Array.isArray(input) || typeof input !== 'object')
        throw new Error('JSON object required');
      let result;
      if (path === '/api/bots') result = engine.bot(input);
      else if (path === '/api/chats') result = engine.chat(input);
      else if (path === '/api/tasks') result = engine.task(input);
      else if (path === '/api/schedules') result = engine.schedule(input);
      else if (path === '/api/schedules/toggle')
        result = engine.toggleSchedule(input.id, input.enabled);
      else if (path === '/api/tasks/cancel') result = engine.cancel(input.id);
      else if (path === '/api/tasks/retry') {
        const old = store.find('tasks', input.id);
        if (!['failed', 'cancelled', 'interrupted'].includes(old.status))
          throw new Error('Only failed, interrupted, or cancelled tasks can be retried');
        result = engine.task({ chatId: old.chatId, parentId: old.parentId, prompt: old.prompt });
      } else {
        send(404, { error: 'Unknown route' });
        return;
      }
      send(200, result);
      engine.tick();
    } catch (e) {
      if (!res.headersSent) send(400, { error: e.message });
      else res.end();
    }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
    });
  } catch (error) {
    store.close();
    throw error;
  }
  const timer = setInterval(() => engine.tick(), 1000);
  engine.tick();
  let closing;
  const close = () =>
    (closing ??= (async () => {
      clearInterval(timer);
      await engine.close();
      await new Promise((resolve) => server.close(resolve));
      store.close();
    })());
  return { server, engine, store, url: `http://127.0.0.1:${server.address().port}`, close };
}
