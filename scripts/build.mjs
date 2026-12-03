import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(args) {
  const res = spawnSync(npmCmd, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (res.error) {
    console.error(res.error);
    process.exit(1);
  }
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

const hasClientDeps = fs.existsSync(
  path.join(rootDir, 'client', 'node_modules', 'vite', 'package.json')
);
if (!hasClientDeps) {
  console.log('[Kalai Build] Installing client dependencies...');
  run(['--prefix', 'client', 'install', '--no-audit', '--no-fund']);
}

const hasServerDeps = fs.existsSync(
  path.join(rootDir, 'server', 'node_modules', 'express', 'package.json')
);
if (!hasServerDeps) {
  console.log('[Kalai Build] Installing server dependencies...');
  run(['--prefix', 'server', 'install', '--no-audit', '--no-fund']);
}

run(['--prefix', 'client', 'run', 'build']);
