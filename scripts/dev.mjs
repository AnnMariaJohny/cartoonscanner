import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';

function start(name, cwd, args) {
  const child = spawn(npm, args, {
    cwd: resolve(process.cwd(), cwd),
    stdio: 'inherit',
    shell: isWin,
  });
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return child;
}

const backend = start('backend', 'backend', ['run', 'local']);
const frontend = start('frontend', 'frontend', ['run', 'dev']);

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
