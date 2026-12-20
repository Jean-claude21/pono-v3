import { fileURLToPath, URL } from 'node:url';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // The preview is opened through the sandbox's own address: allow it. PORT is read here, not in
  // package.json, so `npm start` works the same on Linux, macOS and Windows.
  server: { allowedHosts: true, host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) },
  plugins: [tanstackStart(), react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
