#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { startServer } from './server.mjs';

const args = process.argv.slice(2);
const command = args.shift() || 'help';
const option = (name, fallback) => {
  const index = args.indexOf(name);
  if (index < 0) return fallback;
  if (!args[index + 1] || args[index + 1].startsWith('--'))
    throw new Error(`Missing value for ${name}`);
  const value = args[index + 1];
  args.splice(index, 2);
  return value;
};
const dir = resolve(
  option('--state', process.env.WORKBENCH_STATE || join(homedir(), '.local/share/muse-workbench')),
);
const port = Number(option('--port', process.env.WORKBENCH_PORT || '8787'));
try {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port must be 1–65535');
  if (command === 'serve') {
    const app = await startServer({ dir, port });
    console.log(
      `Muse Workbench: ${app.url}\nState: ${dir}\nCtrl-C stops the server and interrupts running tasks.`,
    );
    for (const sig of ['SIGINT', 'SIGTERM'])
      process.once(sig, () => app.close().then(() => process.exit(0)));
  } else if (command === 'api') {
    const path = args.shift();
    if (!path?.startsWith('/api/'))
      throw new Error('Use workbench api /api/state or workbench api /api/tasks JSON');
    const body = args.shift();
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-Workbench': '1' },
      body,
      signal: AbortSignal.timeout(10000),
    });
    console.log(JSON.stringify(await response.json(), null, 2));
    if (!response.ok) process.exitCode = 1;
  } else if (command === 'doctor') {
    const binary = process.env.MUSE_BIN || 'muse';
    const result = spawnSync(binary, ['exec', '--help'], { encoding: 'utf8', timeout: 15000 });
    const help = result.stdout || '';
    const flags = ['--json', '--prompt-file', '--session-id', '--workspace', '--max-model-steps'];
    const supported = result.status === 0 && flags.every((flag) => help.includes(flag));
    console.log(
      JSON.stringify(
        {
          node: process.version,
          platform: process.platform,
          state: dir,
          lockPresent: existsSync(join(dir, 'server.lock')),
          museCommand: binary,
          museHeadlessContract: supported,
          note: 'CLI availability is not login, billing, or hosted model verification. Echo works without Muse.',
        },
        null,
        2,
      ),
    );
    if (!supported) process.exitCode = 1;
  } else if (command === 'unlock') {
    const path = join(dir, 'server.lock');
    const { pid } = JSON.parse(readFileSync(path, 'utf8'));
    if (!Number.isInteger(pid) || pid < 1) throw new Error('Invalid lock; inspect manually.');
    try {
      process.kill(pid, 0);
      throw new Error(`Process ${pid} is still alive; will not unlock.`);
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
    unlinkSync(path);
    console.log(
      'Removed stale server lock. Inspect any interrupted child processes before restarting.',
    );
  } else if (command === 'backup') {
    if (existsSync(join(dir, 'server.lock'))) throw new Error('Stop the server before backup.');
    const target = args.shift();
    if (!target) throw new Error('Use workbench backup /path/to/new-backup-directory');
    const dest = resolve(target);
    if (existsSync(dest) || dest === dir || dest.startsWith(`${dir}/`))
      throw new Error('Backup destination must be a new directory outside state.');
    // Create only the destination itself without `recursive`, so a destination that
    // appears after the check above still fails with EEXIST instead of being reused.
    mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
    mkdirSync(dest, { mode: 0o700 });
    chmodSync(dest, 0o700);
    // Copy the entries, not the state directory onto dest: Node 24+ rejects copying a
    // directory onto an existing one when errorOnExist is set.
    // Recreate top-level links directly: Node 22 and 24 cpSync fail on a link whose
    // target is missing when that link is itself the copy source.
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const from = join(dir, entry.name);
      const to = join(dest, entry.name);
      if (entry.isSymbolicLink()) symlinkSync(resolve(dir, readlinkSync(from)), to);
      else cpSync(from, to, { recursive: true, force: false, errorOnExist: true });
    }
    console.log(`Backup copied to ${dest}. Treat it as private; it includes prompts and outputs.`);
  } else if (command === 'help') {
    console.log(
      'Muse Workbench\n\nworkbench serve [--state PATH] [--port 8787]\nworkbench doctor [--state PATH]\nworkbench api /api/state [--port 8787]\nworkbench api /api/tasks \'{"chatId":"...","prompt":"..."}\'\nworkbench backup /new/backup/path [--state PATH]\nworkbench unlock [--state PATH]\n\nBackends: echo (no model), muse-echo (official CLI echo), muse (official CLI Meta provider).\nThe workbench keeps Muse approvals and sandbox defaults. Login separately with muse login.',
    );
  } else throw new Error(`Unknown command: ${command}`);
} catch (error) {
  console.error(`workbench: ${error.message}`);
  process.exitCode = 1;
}
