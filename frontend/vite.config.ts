import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 5173 is the origin the backend's CORS_ORIGIN allows by default.
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    // Page tests click and type through whole flows; 5 s was too tight on a
    // slower Windows PC running 15 jsdom files in parallel.
    testTimeout: 15_000,
    // A known value, so tests never depend on a developer's .env.
    // Indian time, so date tests are exact and match the app's main audience.
    env: { VITE_API_URL: 'http://api.test', TZ: 'Asia/Kolkata' },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/vite-env.d.ts'],
    },
  },
});
