import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react()],
  // the project lives in a OneDrive folder, where file-change events are unreliable
  server: { watch: { usePolling: true, interval: 300 } },
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx,mjs}'],
    // the fairness tests grade every design the shop allows, which takes a few seconds per lesson
    testTimeout: 60000,
  },
})
