import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // Only PORT is read here. Never pass server secrets into `define`.
  const port = loadEnv(mode, '..', 'PORT').PORT || '3001'
  const target = `http://localhost:${port}`
  return {
    plugins: [react()],
    // Loaded only in two-device games. Prepared early, or the first use would reload the page.
    optimizeDeps: { include: ['agora-rtc-sdk-ng'] },
    server: {
      port: 5173,
      strictPort: true,
      proxy: { '/api': target, '/ws': { target, ws: true } },
    },
  }
})
