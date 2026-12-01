import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@healthcare-system/shared': fileURLToPath(
          new URL('../../packages/shared/src/index.ts', import.meta.url),
        ),
      },
    },
    server: {
      port: 5173,
      proxy: {
        // Khi VITE_USE_MOCK=false, mọi request /api sẽ được chuyển sang backend local
        '/api': {
          target: env.VITE_API_PROXY_TARGET || 'http://localhost:3000',
          changeOrigin: true,
        },
        // WebSocket (chat, thông báo): trình duyệt không gắn được header Authorization nên token đi theo query access_token
        '/ws': {
          target: (env.VITE_API_PROXY_TARGET || 'http://localhost:3000').replace(/^http/, 'ws'),
          ws: true,
        },
      },
    },
  };
});
