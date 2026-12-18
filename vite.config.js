import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const API_PROXY = {
  '/api': {
    target: 'http://127.0.0.1:8787',
    changeOrigin: false,
  },
}

export default defineConfig({
  plugins: [react()],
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
    rollupOptions: {
      output: {
        // Split stable, rarely-changing eager vendors out of the app entry so a
        // release only invalidates the small app chunk in browser caches.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react-vendor'
          if (/node_modules[\\/]zod[\\/]/.test(id)) return 'zod'
          return undefined
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
  },
})
