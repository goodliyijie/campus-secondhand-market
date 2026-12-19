// [AI-GENERATED] /uploads 上传目录代理由 AI 生成。
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // 同源代理，refresh Cookie 才能正常写入与携带
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true
      },
      // 后端托管的商品图片；上传成功后返回 /uploads/...
      '/uploads': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true
      }
    }
  }
});
