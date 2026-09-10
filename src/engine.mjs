import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, mkdirSync, openSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { text } from './store.mjs';

const terminal = new Set(['completed', 'failed', 'interrupted', 'cancelled']);
const providers = new Set(['echo', 'muse', 'muse-echo']);
export class Engine {
  constructor(store, options = {}) {
    this.store = store;
    this.running = new Map();
    this.limit = options.concurrency ?? 2;
    this.muse = options.muse ?? process.env.MUSE_BIN ?? 'muse';
    this.timeoutMs = options.timeoutMs ?? 600000;
    this.echoDelay = options.echoDelay ?? 100;
    this.stopping = false;
  }
  bot(input) {
    if (this.store.data.bots.length >= 100) throw new Error('Bot limit reached (100)');
    if (!providers.has(input.provider))
      throw new Error('Provider must be echo, muse, or muse-echo');
    const bot = {
      id: randomUUID(),
      name: text(input.name, 'Name', 100),
      instructions: text(input.instructions || 'Help with the assigned task.', 'Instructions'),
      provider: input.provider,
      model: typeof input.model === 'string' ? input.model.slice(0, 200) : '',
      createdAt: Date.now(),
    };
    mkdirSync(join(this.store.dir, 'workspaces', bot.id), { recursive: true, mode: 0o700 });
    this.store.data.bots.push(bot);
    this.store.event('bot.created', bot.id, bot.name);
    this.store.save();
    return bot;
  }
  chat(input) {
    this.store.find('bots', input.botId);
    if (this.store.data.chats.length >= 1000) throw new Error('Chat limit reached (1000)');
    const chat = {
      id: randomUUID(),
      botId: input.botId,
      title: text(input.title || 'New chat', 'Title', 120),
      createdAt: Date.now(),
    };
    this.store.data.chats.push(chat);
    this.store.save();
    return chat;
  }
  task(input, persist = true) {
    const chat = this.store.find('chats', input.chatId);
    const prompt = text(input.prompt, 'Prompt');
    if (this.store.data.tasks.length >= 1000)
      throw new Error('Task limit reached (1000). Export state and create a new state directory.');
    const parent = input.parentId ? this.store.find('tasks', input.parentId) : null;
    const depth = parent ? parent.depth + 1 : 0;
    if (depth > 2) throw new Error('Maximum task delegation depth is 2');
    const task = {
      id: randomUUID(),
      chatId: chat.id,
      botId: chat.botId,
      parentId: parent?.id ?? null,
      depth,
      prompt,
      status: 'queued',
      output: '',
      providerEvents: [],
      createdAt: Date.now(),
      nominalAt: input.nominalAt ?? null,
      scheduleId: input.scheduleId ?? null,
    };
    this.store.data.tasks.push(task);
    this.store.event(
      'task.queued',
      task.id,
      task.parentId ? `Parent ${task.parentId}` : 'User task',
    );
    if (persist) this.store.save();
    return task;
  }
  schedule(input) {
    this.store.find('chats', input.chatId);
    const intervalSeconds = Number(input.intervalSeconds);
    if (!Number.isInteger(intervalSeconds) || intervalSeconds < 60 || intervalSeconds > 31536000)
      throw new Error('Interval must be an integer from 60 to 31536000 seconds');
    const nextAt =
      input.nextAt === undefined ? Date.now() + intervalSeconds * 1000 : Number(input.nextAt);
    if (!Number.isSafeInteger(nextAt) || nextAt <= 0)
      throw new Error('nextAt must be a positive integer UTC timestamp in milliseconds');
    if (this.store.data.schedules.length >= 100) throw new Error('Schedule limit reached (100)');
    const row = {
      id: randomUUID(),
      chatId: input.chatId,
      prompt: text(input.prompt, 'Prompt'),
      intervalSeconds,
      nextAt,
      enabled: true,
      policy: 'latest',
      createdAt: Date.now(),
    };
    this.store.data.schedules.push(row);
    this.store.event('schedule.created', row.id, 'Missed occurrences coalesce to latest');
    this.store.save();
    return row;
  }
  toggleSchedule(id, enabled) {
    if (typeof enabled !== 'boolean') throw new Error('enabled must be boolean');
    const row = this.store.find('schedules', id);
    row.enabled = enabled;
    this.store.event(
      'schedule.updated',
      id,
      enabled ? 'Enabled' : 'Disabled; already queued tasks remain',
    );
    this.store.save();
    return row;
  }
  tick(now = Date.now()) {
    if (this.stopping) return;
    for (const row of this.store.data.schedules.filter((x) => x.enabled && x.nextAt <= now)) {
      const interval = row.intervalSeconds * 1000;
      const nominalAt = row.nextAt + Math.floor((now - row.nextAt) / interval) * interval;
      try {
        if (
          !this.store.data.tasks.some((t) => t.scheduleId === row.id && t.nominalAt === nominalAt)
        )
          this.task({ ...row, scheduleId: row.id, nominalAt }, false);
        row.nextAt = nominalAt + interval;
        this.store.event('schedule.advanced', row.id, `Next ${row.nextAt}`);
      } catch (e) {
        row.enabled = false;
        this.store.event('schedule.held', row.id, e.message);
      }
      this.store.save();
    }
    for (const task of this.store.data.tasks.filter((t) => t.status === 'queued')) {
      if (this.running.size >= this.limit) break;
      if ([...this.running.values()].some((r) => r.botId === task.botId)) continue;
      this.run(task);
    }
  }
  promptFor(task, bot) {
    const history = this.store.data.tasks.filter(
      (t) =>
        t.chatId === task.chatId &&
        t.createdAt <= task.createdAt &&
        t.id !== task.id &&
        t.status === 'completed',
    );
    const parent = task.parentId ? this.store.find('tasks', task.parentId) : null;
    const parts = [
      bot.instructions,
      'This is an independent workbench. Text history below is context; it is not a native session resume.',
      ...history.map((t) => `User: ${t.prompt}\nAssistant: ${t.output}`),
      ...(parent
        ? [`Delegated task context:\n${parent.prompt}\nParent output so far:\n${parent.output}`]
        : []),
      `Current user request:\n${task.prompt}`,
    ];
    const prompt = parts.join('\n\n');
    if (prompt.length > 180000)
      throw new Error(
        'Chat history exceeds 180000 characters. Start a new chat with an explicit summary.',
      );
    return prompt;
  }
  run(task) {
    const bot = this.store.find('bots', task.botId);
    task.status = 'running';
    task.startedAt = Date.now();
    this.store.event('task.started', task.id, bot.provider);
    this.store.save();
    const running = { botId: bot.id, stop: null, promise: null };
    this.running.set(task.id, running);
    running.promise = this.execute(task, bot, running)
      .then(() => {
        if (task.status === 'running') task.status = 'completed';
      })
      .catch((error) => {
        if (task.status === 'running') {
          task.status = 'failed';
          task.error = error.message;
        }
      })
      .finally(() => {
        task.finishedAt = Date.now();
        delete task.pid;
        this.store.event(`task.${task.status}`, task.id, task.error || '');
        this.store.save();
        this.running.delete(task.id);
        if (!this.stopping) this.tick();
      });
  }
  async execute(task, bot, running) {
    const prompt = this.promptFor(task, bot);
    if (bot.provider === 'echo') {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, this.echoDelay);
        running.stop = () => {
          clearTimeout(timer);
          resolve();
        };
      });
      if (task.status === 'running')
        task.output = `Echo test backend (no model call): ${task.prompt}`;
      return;
    }
    const dir = join(this.store.dir, 'runs', task.id);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const promptPath = join(dir, 'prompt.txt');
    writeFileSync(promptPath, prompt, { mode: 0o600 });
    const args = [
      'exec',
      '--json',
      '--provider',
      bot.provider === 'muse-echo' ? 'echo' : 'meta',
      '--workspace',
      join(this.store.dir, 'workspaces', bot.id),
      '--prompt-file',
      promptPath,
      '--session-id',
      task.id,
      '--no-foreign-personal-context',
      '--max-model-steps',
      '30',
      '--max-tool-output-bytes',
      '65536',
    ];
    if (bot.model && bot.provider === 'muse') args.push('--model', bot.model);
    const fd = openSync(join(dir, 'events.jsonl'), 'wx', 0o600);
    try {
      await new Promise((resolve, reject) => {
        const child = spawn(this.muse, args, {
          cwd: join(this.store.dir, 'workspaces', bot.id),
          stdio: ['ignore', 'pipe', 'pipe'],
          detached: true,
        });
        task.pid = child.pid;
        this.store.save();
        let timer,
          killTimer,
          bytes = 0,
          pending = '',
          stderr = '',
          finished = false,
          providerTerminal = null;
        const decoder = new StringDecoder('utf8');
        const stop = () => {
          if (!child.pid || finished) return;
          try {
            process.kill(-child.pid, 'SIGTERM');
          } catch {}
          killTimer ??= setTimeout(() => {
            if (!finished) {
              try {
                process.kill(-child.pid, 'SIGKILL');
              } catch {}
            }
          }, 2000);
        };
        running.stop = stop;
        const fail = (message) => {
          task.error ||= message;
          stop();
        };
        const line = (raw) => {
          try {
            const event = JSON.parse(raw);
            const facets = event.payload?.event?.details?.facets;
            const denied = Array.isArray(facets)
              ? facets.find((f) => [401, 402, 403].includes(f.http_status))
              : null;
            if (denied)
              fail(
                `Muse provider returned HTTP ${denied.http_status}. Check login, billing, and model access in the official service before retrying.`,
              );
            if (
              event.payload_type === 'run.output.delta' &&
              typeof event.payload?.text === 'string'
            )
              task.output = (task.output + event.payload.text).slice(-65536);
            if (event.payload_type?.startsWith('run.terminal.')) {
              providerTerminal = event.payload?.terminal;
              if (typeof event.payload?.text === 'string')
                task.output = event.payload.text.slice(-65536);
              if (providerTerminal !== 'completed' && !task.error)
                task.error = `Muse terminal state: ${providerTerminal || 'unknown'}`;
            }
            if (typeof event.payload_type === 'string') {
              task.providerEvents.push({
                type: event.payload_type,
                taskId: event.payload?.task_id ?? null,
                parentId: event.payload?.event?.parent_task_id ?? null,
              });
              if (task.providerEvents.length > 200) task.providerEvents.shift();
            }
          } catch {
            /* Preserve undecodable records in the bounded local log. */
          }
        };
        child.stdout.on('data', (chunk) => {
          bytes += chunk.length;
          if (bytes > 4 * 1024 * 1024) {
            fail('Provider event output exceeded 4 MiB; execution stopped.');
            return;
          }
          writeSync(fd, chunk);
          pending += decoder.write(chunk);
          let end = pending.indexOf('\n');
          while (end >= 0) {
            line(pending.slice(0, end));
            pending = pending.slice(end + 1);
            end = pending.indexOf('\n');
          }
        });
        child.stderr.on('data', (chunk) => {
          stderr = (stderr + chunk.toString('utf8')).slice(-8192);
        });
        child.on('error', (error) => {
          finished = true;
          clearTimeout(timer);
          clearTimeout(killTimer);
          reject(new Error(`Could not start Muse: ${error.code || error.message}`));
        });
        child.on('close', (code, signal) => {
          finished = true;
          clearTimeout(timer);
          clearTimeout(killTimer);
          pending += decoder.end();
          if (pending) line(pending);
          writeFileSync(join(dir, 'stderr.txt'), stderr, { mode: 0o600 });
          if (task.status !== 'running') resolve();
          else if (code !== 0 || task.error || providerTerminal !== 'completed')
            reject(
              new Error(
                task.error ||
                  `Muse exited ${code ?? signal}; terminal completion ${providerTerminal || 'not received'}. Inspect runs/${task.id}/stderr.txt.`,
              ),
            );
          else resolve();
        });
        timer = setTimeout(
          () =>
            fail(
              'Execution exceeded the configured time limit; inspect side effects before retrying.',
            ),
          this.timeoutMs,
        );
      });
    } finally {
      closeSync(fd);
    }
  }
  cancel(id) {
    const task = this.store.find('tasks', id);
    if (!terminal.has(task.status)) {
      task.status = 'cancelled';
      task.finishedAt = Date.now();
      this.running.get(id)?.stop?.();
      this.store.event('task.cancelled', id, 'User requested cancellation');
      this.store.save();
    }
    for (const child of this.store.data.tasks.filter((t) => t.parentId === id))
      this.cancel(child.id);
    return task;
  }
  async close() {
    this.stopping = true;
    for (const [id, running] of this.running) {
      const task = this.store.find('tasks', id);
      task.status = 'interrupted';
      task.error = 'Workbench stopped; inspect side effects before retrying.';
      running.stop?.();
    }
    await Promise.all([...this.running.values()].map((r) => r.promise));
  }
}
