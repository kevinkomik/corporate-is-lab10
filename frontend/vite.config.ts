import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { visualizer } from 'rollup-plugin-visualizer'

const apiTarget = process.env.VITE_PROXY_TARGET ?? 'http://127.0.0.1:8000'

// Анализ сборки включается отдельно: ANALYZE=1 npm run build
const analyze = process.env.ANALYZE === '1'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    ...(analyze
      ? [
          visualizer({
            filename: 'dist/stats.html',
            template: 'treemap',
            gzipSize: true,
          }),
          visualizer({ filename: 'dist/stats.json', template: 'raw-data' }),
        ]
      : []),
  ],
  server: {
    // changeOrigin: false — Django видит Host localhost:5173, а не web:8000 (его нет в ALLOWED_HOSTS)
    proxy: {
      '/api': { target: apiTarget, changeOrigin: false },
      '/media': { target: apiTarget, changeOrigin: false },
    },
    watch: {
      usePolling: process.env.VITE_USE_POLLING === '1',
    },
  },
})
