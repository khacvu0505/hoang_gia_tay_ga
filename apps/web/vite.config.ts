import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// /api/* → the NestJS API on :3100 (PORT in apps/api/.env), so the browser never needs CORS in dev.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3100', changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
    },
  },
});
