import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import branding from './branding.json' with { type: 'json' }

// The packaged app never talks to the network: the production policy forbids any connection.
const CSP_PROD =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
  "font-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'"
// The dev server needs inline preamble scripts and a websocket for hot reload.
const CSP_DEV =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data:; font-src 'self' data:; connect-src 'self' ws://localhost:5173"

export default defineConfig(({ command }) => ({
  root: 'src/renderer',
  base: './',
  plugins: [
    react(),
    {
      name: 'brand-and-csp',
      transformIndexHtml: (html: string) =>
        html
          .replaceAll('%APP_NAME%', branding.productName)
          .replace('%CSP%', command === 'build' ? CSP_PROD : CSP_DEV),
    },
  ],
  build: { outDir: '../../dist/renderer', emptyOutDir: true, chunkSizeWarningLimit: 900 },
  server: { port: 5173, strictPort: true },
}))
