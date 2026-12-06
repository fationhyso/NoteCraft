import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Adds the preview marker to the page when the build is made with
 * NOTECRAFT_PREVIEW=1. The app only answers from built-in an example workspace when it
 * finds that marker, so an ordinary build behaves exactly as before.
 */
function previewMarker() {
  // Read from the build's environment. Declared locally so the project needs no
  // extra type package: this file is the only place that touches it.
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const enabled = env?.NOTECRAFT_VITE_PREVIEW === '1';
  return {
    name: 'notecraft-preview-marker',
    transformIndexHtml(html: string) {
      if (!enabled) return html;
      return html.replace('<head>', '<head>\n    <meta name="notecraft-preview" content="1" />');
    },
  };
}

export default defineConfig({
  plugins: [react(), previewMarker()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8000' },
  },
  build: {
    chunkSizeWarningLimit: 1200,
  },
});
