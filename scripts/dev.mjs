// Runs the API and the storefront dev server together (works on Windows, macOS and Linux).
import { spawn } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const procs = ['server', 'client'].map((ws) => {
  const p = spawn(npm, ['run', 'dev', '--workspace', ws], { stdio: 'inherit', shell: process.platform === 'win32' });
  p.on('exit', (code) => { if (code) { console.error(`[${ws}] exited with code ${code}`); stop(code); } });
  return p;
});

function stop(code = 0) {
  for (const p of procs) if (!p.killed) p.kill();
  process.exit(code);
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
