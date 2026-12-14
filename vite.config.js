import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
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
