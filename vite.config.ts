import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['APP_ORIGIN', 'PORT']);
  const localPort = /^http:\/\/localhost:(\d+)\/?$/.exec(env.APP_ORIGIN || '')?.[1];

  return {
    plugins: [react()],
    cacheDir: '.vite-cache',
    publicDir: 'Public',
    base: '/',
    server: {
      host: 'localhost',
      port: localPort ? Number(localPort) : 5173,
      strictPort: true,
      proxy: {
        '/api': 'http://127.0.0.1:' + (env.PORT || '3001'),
      },
    },
  };
});

