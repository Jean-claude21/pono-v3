import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

// Tests run without the application's plugins: they check rules, texts and shape.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['tests/**/*.test.ts'] },
});
