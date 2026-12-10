import { defineConfig } from 'vite';

const URL_API_LOCAL = process.env['API_URL'] ?? 'http://127.0.0.1:4000';

export default defineConfig({
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: URL_API_LOCAL,
        changeOrigin: true,
        rewrite: (ruta) => ruta.replace(/^\/api/, ''),
      },
    },
  },
});
