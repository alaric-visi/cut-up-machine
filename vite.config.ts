import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

const DESCRIPTION = 'Cut up, fold in and rearrange text with chance operations, after Burroughs, Gysin and Tzara.';

/**
 * `base` defaults to './' so the built app works from any sub-path
 * (for example https://<user>.github.io/cut-up-machine/). Set CUM_BASE to pin an absolute base.
 */
export default defineConfig({
  base: process.env.CUM_BASE ?? './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'The Cut Up Machine',
        short_name: 'Cut Up',
        description: DESCRIPTION,
        lang: 'en-GB',
        theme_color: '#121212',
        background_color: '#121212',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      // Precache the app and its WOFF2 fonts so it works offline. (.woff files are for old browsers only.)
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
    }),
  ],
  build: { target: 'es2022', sourcemap: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
