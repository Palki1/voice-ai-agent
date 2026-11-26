import { spawn } from 'node:child_process';

console.log('[SalesPilot AI] Starting Backend Server and Frontend Client...');

const server = spawn('npm', ['run', 'dev'], { cwd: 'server', stdio: 'inherit', shell: true });
const client = spawn('npm', ['run', 'dev'], { cwd: 'client', stdio: 'inherit', shell: true });

function shutdown() {
  server.kill();
  client.kill();
  process.exit();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
