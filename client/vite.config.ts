import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { inkrr } from '@azrodorza/inkrr/vite';

export default defineConfig({
  // Inkrr sets the theme before first paint (inline script in <head>); the app is in French only.
  plugins: [react(), inkrr({ app: 'trainerr', lang: false })],
  server: {
    port: 5175,
    proxy: { '/api': 'http://localhost:3002', '/media': 'http://localhost:3002' },
  },
  build: { sourcemap: false, target: 'es2019' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
