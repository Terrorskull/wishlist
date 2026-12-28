/// <reference types="node" />
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Owned by release-please.
const version = readFileSync(new URL('../version.txt', import.meta.url), 'utf8').trim()

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Every asset is its own file: the content security policy refuses inlined fonts.
  build: { assetsInlineLimit: 0 },
  server: {
    proxy: { '/api': 'http://localhost:8080' },
  },
  test: {
    environment: 'jsdom',
  },
})
