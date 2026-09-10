import { randomUUID } from 'node:crypto';
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

export const text = (value, label, max = 20000) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw new Error(`${label} must contain 1–${max} characters`);
  return value.trim();
};
export function atomicWrite(path, value) {
  const tmp = `${path}.${randomUUID()}.tmp`;
  const fd = openSync(tmp, 'wx', 0o600);
  try {
    writeFileSync(fd, value);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(tmp, path);
}
export class Store {
  constructor(dir) {
    this.dir = resolve(dir);
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    this.lock = join(this.dir, 'server.lock');
    try {
      this.fd = openSync(this.lock, 'wx', 0o600);
    } catch {
      throw new Error(
        `State is locked. Stop its server, or run workbench unlock after a crash: ${this.dir}`,
      );
    }
    writeFileSync(this.fd, JSON.stringify({ pid: process.pid, created: new Date().toISOString() }));
    try {
      this.path = join(this.dir, 'state.json');
      this.data = existsSync(this.path)
        ? JSON.parse(readFileSync(this.path, 'utf8'))
        : { version: 1, bots: [], chats: [], tasks: [], schedules: [], events: [] };
      if (
        this.data.version !== 1 ||
        ['bots', 'chats', 'tasks', 'schedules', 'events'].some((k) => !Array.isArray(this.data[k]))
      )
        throw new Error('Unsupported or corrupt state file; restore a backup.');
      for (const task of this.data.tasks)
        if (task.status === 'running') {
          if (Number.isInteger(task.pid) && task.pid > 0) {
            try {
              process.kill(task.pid, 0);
              throw new Error(
                `Possible orphan process ${task.pid} for task ${task.id} is still alive. Inspect it before restarting; no process was killed.`,
              );
            } catch (error) {
              if (error.code !== 'ESRCH') throw error;
            }
          }
          task.status = 'interrupted';
          task.error = 'Server stopped during execution. Inspect side effects before retrying.';
          task.finishedAt = Date.now();
          delete task.pid;
        }
      this.save();
    } catch (error) {
      this.close();
      throw error;
    }
  }
  save() {
    atomicWrite(this.path, `${JSON.stringify(this.data, null, 2)}\n`);
  }
  event(kind, id, detail) {
    this.data.events.push({ at: Date.now(), kind, id, detail });
    if (this.data.events.length > 2000) this.data.events.shift();
  }
  find(collection, id) {
    const row = this.data[collection].find((x) => x.id === id);
    if (!row) throw new Error(`Unknown ${collection} ID`);
    return row;
  }
  close() {
    if (this.fd !== undefined) {
      closeSync(this.fd);
      this.fd = undefined;
      unlinkSync(this.lock);
    }
  }
}
