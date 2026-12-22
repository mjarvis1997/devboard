import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Dev only: the page on 4301 with the API from `bun run dev:server` on DEVBOARD_PORT, else the default 20000.
// In normal use the server serves web/dist itself.
const BOARD = `http://localhost:${process.env.DEVBOARD_PORT ?? 20000}`

export default defineConfig({
  root: new URL('.', import.meta.url).pathname,
  plugins: [react(), tailwindcss()],
  // three.js is its own lazily loaded chunk for /pets, so a large chunk there is expected.
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 900 },
  server: {
    port: 4301,
    proxy: {
      '/api': { target: BOARD },
      '/hooks': { target: BOARD },
    },
  },
})
