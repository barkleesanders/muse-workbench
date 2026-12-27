#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWrite } from '../src/store.mjs';

const args = process.argv.slice(2);
const value = (name, fallback) => {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  const v = args[i + 1];
  if (!v || v.startsWith('--')) throw new Error(`Missing ${name} value`);
  args.splice(i, 2);
  return v;
};
try {
  if (!['darwin', 'linux'].includes(process.platform))
    throw new Error('Supported platforms: macOS and Linux. On Windows use a Linux environment.');
  if (Number(process.versions.node.split('.')[0]) < 22)
    throw new Error('Node.js 22 or newer is required.');
  const prefix = resolve(value('--prefix', join(homedir(), '.local')));
  const state = resolve(value('--state', join(homedir(), '.local/share/muse-workbench')));
  const port = value('--port', '8787');
  const start = args.includes('--start'),
    withMuse = args.includes('--with-muse');
  if (args.some((x) => !['--start', '--with-muse'].includes(x)))
    throw new Error('Options: --prefix PATH --state PATH --port N --start --with-muse');
  const root = fileURLToPath(new URL('../', import.meta.url));
  const { version } = JSON.parse(readFileSync(join(root, 'package.json')));
  const base = join(prefix, 'share', 'muse-workbench-app');
  const release = join(base, `${version}-${randomUUID()}`);
  const launcher = join(prefix, 'bin', 'workbench');
  if (existsSync(launcher) && !readFileSync(launcher, 'utf8').includes('# muse-workbench launcher'))
    throw new Error(`Refusing to replace unrelated command: ${launcher}`);
  mkdirSync(release, { recursive: true, mode: 0o700 });
  for (const file of [
    'src',
    'public',
    'docs',
    'evidence',
    'magazine.html',
    'README.md',
    'LICENSE',
    'package.json',
  ])
    cpSync(join(root, file), join(release, file), { recursive: true });
  const checked = spawnSync(process.execPath, ['--check', join(release, 'src/cli.mjs')], {
    stdio: 'inherit',
  });
  if (checked.status !== 0) throw new Error('Installed CLI failed syntax validation');
  if (withMuse) {
    const installer = join(release, 'muse-official-install.sh');
    const response = await fetch('https://dev.meta.ai/install.sh', {
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`Official Muse installer returned HTTP ${response.status}`);
    const body = await response.text();
    if (!body.startsWith('#!') || body.length > 1000000)
      throw new Error('Unexpected official installer content');
    writeFileSync(installer, body, { mode: 0o600 });
    console.log(
      'Running the official Muse installer. It manages Muse and may update shell PATH configuration.',
    );
    const installed = spawnSync('bash', [installer], { stdio: 'inherit' });
    if (installed.status !== 0) throw new Error('Official Muse installation failed');
  }
  mkdirSync(join(prefix, 'bin'), { recursive: true, mode: 0o700 });
  const quote = (s) => `'${s.replaceAll("'", "'\\''")}'`;
  atomicWrite(
    launcher,
    `#!/usr/bin/env bash\n# muse-workbench launcher\nexport WORKBENCH_STATE="\${WORKBENCH_STATE:-${state.replace(/["\\$`]/g, '\\$&')}}"\nexec ${quote(process.execPath)} ${quote(join(release, 'src/cli.mjs'))} "$@"\n`,
  );
  chmodSync(launcher, 0o700);
  console.log(
    `Installed: ${launcher}\nState: ${state}\nStart: ${quote(launcher)} serve\nDocs: ${join(release, 'docs/field-guide.html')}\nMuse login remains a separate account step: muse login\nOlder application releases are preserved in ${base}`,
  );
  if (start) {
    const child = spawn(launcher, ['serve', '--port', port], { stdio: 'inherit' });
    child.on('error', (error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
    child.on('exit', (code) => {
      process.exitCode = code ?? 1;
    });
  }
} catch (error) {
  console.error(`install: ${error.message}`);
  process.exitCode = 1;
}
