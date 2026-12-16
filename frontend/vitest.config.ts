import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // иначе Vitest попробует запустить файлы *.spec.ts Playwright как свои
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
})
