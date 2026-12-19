/**
 * [AI-GENERATED] 本文件由 AI 生成，负责首次部署时的依赖安装、建库、迁移和演示数据写入。
 *
 * 首次部署脚本：安装前后端依赖 → 准备 .env → 初始化数据库 → 迁移 → 写入演示数据。
 * 用法：npm run setup
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const serverDir = path.join(root, 'server');
const webDir = path.join(root, 'web');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(cwd, args) {
  console.log(`\n> ${cwd === serverDir ? 'server' : 'web'}: npm ${args.join(' ')}`);
  const result = spawnSync(npm, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  });
  if (result.error) {
    console.error(`执行失败：${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const envFile = path.join(serverDir, '.env');
const envExample = path.join(serverDir, '.env.example');
if (!existsSync(envFile)) {
  if (!existsSync(envExample)) {
    console.error('缺少 server/.env.example，无法生成环境配置');
    process.exit(1);
  }
  copyFileSync(envExample, envFile);
  console.log('已从 server/.env.example 生成 server/.env');
  console.log('请确认 DB_HOST / DB_PORT / DB_USER / DB_PASSWORD 与本机 MySQL 一致。');
}

if (!existsSync(path.join(serverDir, 'node_modules'))) {
  run(serverDir, ['install']);
}
if (!existsSync(path.join(webDir, 'node_modules'))) {
  run(webDir, ['install']);
}

run(serverDir, ['run', 'init-db']);
run(serverDir, ['run', 'migrate']);
run(serverDir, ['run', 'seed-demo']);
run(serverDir, ['run', 'seed:demo100']);

console.log('\n初始化完成。下一步执行：npm run dev');
