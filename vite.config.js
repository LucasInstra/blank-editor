import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const API_PROXY = {
  '/api': {
    target: 'http://127.0.0.1:8787',
    changeOrigin: false,
  },
}

const SW_PATH = fileURLToPath(new URL('./dist/sw.js', import.meta.url))

// Stamp each production build so the service worker installs a fresh cache and
// drops the previous release's hashed chunks instead of growing forever.
function versionServiceWorker() {
  return {
    name: 'padly-sw-version',
    apply: 'build',
    closeBundle() {
      if (!existsSync(SW_PATH)) return
      const buildId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      const source = readFileSync(SW_PATH, 'utf8').replaceAll('__PADLY_BUILD_ID__', buildId)
      writeFileSync(SW_PATH, source)
    },
  }
}

export default defineConfig({
  plugins: [react(), versionServiceWorker()],
  server: {
    proxy: API_PROXY,
  },
  preview: {
    proxy: API_PROXY,
  },
  build: {
    // Heavy, independent tools (jsPDF, html-to-image, JSZip, confetti, TipTap via
    // the lazy editor) are loaded on demand; raise the warning bar to the size
    // of the lazy editor chunk so real regressions in the entry bundle stand out.
    chunkSizeWarningLimit: 600,
  },
  test: {
    environment: 'jsdom',
  },
})
