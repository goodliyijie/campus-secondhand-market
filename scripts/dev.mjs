/**
 * [AI-GENERATED] 本文件由 AI 生成，负责同时启动后端和前端开发服务。
 *
 * 一键启动：同时启动 Express 后端和 Vite 前端。
 * 用法：npm run dev
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const serverDir = path.join(root, 'server');
const webDir = path.join(root, 'web');
const viteEntry = path.join(webDir, 'node_modules', 'vite', 'bin', 'vite.js');

if (!existsSync(path.join(serverDir, 'node_modules'))) {
  console.error('未找到 server/node_modules，请先执行：npm run setup');
  process.exit(1);
}
if (!existsSync(path.join(webDir, 'node_modules'))) {
  console.error('未找到 web/node_modules，请先执行：npm run setup');
  process.exit(1);
}
if (!existsSync(viteEntry)) {
  console.error('未找到 Vite，请先执行：npm run setup');
  process.exit(1);
}

const children = [];
let stopping = false;

function start(name, cwd, entry) {
  const child = spawn(process.execPath, [entry], {
    cwd,
    stdio: 'inherit',
    env: process.env
  });
  children.push({ name, child });
  child.on('exit', (code, signal) => {
    if (stopping) return;
    const reason = signal ? `signal ${signal}` : `code ${code ?? 0}`;
    console.error(`\n[${name}] 已退出（${reason}），正在停止另一个服务…`);
    shutdown(code ?? 1);
  });
  child.on('error', (error) => {
    console.error(`[${name}] 启动失败：${error.message}`);
    shutdown(1);
  });
  return child;
}

function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const { child } of children) {
    if (!child.killed) {
      try {
        child.kill();
      } catch {
        // 忽略退出时的清理错误
      }
    }
  }
  setTimeout(() => process.exit(code), 200);
}

console.log('正在启动后端 http://127.0.0.1:3000/api');
console.log('正在启动前端 http://127.0.0.1:5173');
start('server', serverDir, path.join(serverDir, 'src', 'server.js'));
start('web', webDir, viteEntry);

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
