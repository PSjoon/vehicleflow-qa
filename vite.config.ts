import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  cacheDir:
    process.env.VEHICLEFLOW_E2E === 'true'
      ? 'node_modules/.vite-e2e'
      : 'node_modules/.vite',
  server: { host: '127.0.0.1' },
});
