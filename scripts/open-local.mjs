import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const url = 'http://127.0.0.1:3000';
const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  cwd: root,
  env: { ...process.env, PORT: '3000', SERVE_STATIC: '1' },
  stdio: ['inherit', 'pipe', 'inherit'],
});

let ready = false;
let output = '';
server.stdout.on('data', bytes => {
  process.stdout.write(bytes);
  output = (output + bytes.toString()).slice(-512);
  if (ready || !output.includes(`QuietDesk full-stack server running on ${url}`)) return;
  ready = true;
  if (process.platform === 'win32') {
    const opener = spawn('explorer.exe', [url], { stdio: 'ignore', detached: true });
    opener.on('error', () => console.log(`Open ${url} in a browser.`));
    opener.unref();
  }
});
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
server.on('exit', (code, signal) => { process.exitCode = code ?? (signal === 'SIGINT' ? 0 : 1); });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
