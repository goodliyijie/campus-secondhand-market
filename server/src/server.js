import { createApp } from './app.js';
import { config } from './config/index.js';
import { pool } from './db/pool.js';

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`「楼里清」后端已启动：http://localhost:${config.port}${config.apiPrefix}`);
  console.log(`健康检查：http://localhost:${config.port}${config.apiPrefix}/health`);
});

const shutdown = async (signal) => {
  console.log(`\n收到 ${signal}，正在关闭…`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
