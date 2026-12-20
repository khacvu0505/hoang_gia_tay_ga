import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// /api/* → the NestJS API on :3000, so the browser never needs CORS in dev.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
    },
  },
});
