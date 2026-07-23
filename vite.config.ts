import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.DEPLOY_BASE ?? '/',
  plugins: [react()],
  build: {
    sourcemap: true,
    target: 'es2022',
  },
});
