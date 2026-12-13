import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // The source directory is bind-mounted in Compose and may not be writable
  // by the non-root Node user. Keep Vite's optimizer cache in the container's
  // writable temporary directory instead of client/node_modules/.vite.
  cacheDir: '/tmp/stockcheck-vite-cache',
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    fsModuleCache: false,
    clearMocks: true,
    restoreMocks: true,
  },
});
