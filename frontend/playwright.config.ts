import { defineConfig, devices } from '@playwright/test'

// Тесты идут против уже запущенного магазина: dev (docker compose up) или стенда (лабораторная №10)
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  // Вход и оформление — это несколько последовательных запросов через прокси Vite,
  // на медленной машине стандартных 5 секунд ожидания не хватает
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    ignoreHTTPSErrors: true,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
