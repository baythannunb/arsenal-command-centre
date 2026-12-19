import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

// Publishes /version.json at build time so the app can check whether a newer version is live.
const appVersion = /APP_VERSION\s*=\s*'([^']+)'/.exec(readFileSync('src/version.ts', 'utf8'))?.[1] ?? 'unknown'
const versionFile = () => ({
  name: 'version-file',
  generateBundle() {
    // @ts-ignore emitFile exists on the rollup plugin context
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: appVersion }) })
  },
})

const base = process.env.VITE_BASE_PATH || '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    versionFile(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-180.png', 'logo-64.png'],
      manifest: {
        name: 'Arsenal Account Command Centre',
        short_name: 'Command Centre',
        description: 'Fan account analytics and content planning. Unofficial, not affiliated with Arsenal FC.',
        theme_color: '#0a0a0b',
        background_color: '#0a0a0b',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
})
