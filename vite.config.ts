import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command, mode }) => {
  // A production build without its database settings would ship a site that cannot work.
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) {
      throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY before building TeamBridge (see docs/DEPLOY.md).')
    }
  }
  return {
  plugins: [react(), tailwindcss()],
  test: {
    // Logic tests run in node; component tests opt into a DOM with `// @vitest-environment happy-dom`.
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    testTimeout: 30_000,
    // A developer's .env.local may switch on staging student mode; tests always run the real, adults-only app.
    env: { VITE_STUDENT_MODE: '' },
    coverage: {
      // V8 coverage needs Node's inspector, which Bun does not provide.
      provider: 'istanbul',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx', 'src/types.ts'],
      reporter: ['text-summary', 'json-summary', 'html'],
      reportsDirectory: 'coverage',
      // Floors just under the measured levels, so coverage can only go up. Lines meet the 80% target.
      thresholds: { lines: 80, statements: 76, functions: 70, branches: 67 },
    },
  },
}
})
