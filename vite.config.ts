import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  // Relative base: the same build runs at a domain root, under /<repo>/ on GitHub Pages, or from any folder.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
  worker: { format: 'es' },
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        id: './',
        name: 'Mood Synth',
        short_name: 'Mood Synth',
        description:
          'A generative music instrument. Pick a mood, touch the picture, and it composes forever.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#06262b',
        theme_color: '#06262b',
        categories: ['music', 'entertainment', 'productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
        screenshots: [
          {
            src: 'screenshots/wide.jpg',
            sizes: '2880x1800',
            type: 'image/jpeg',
            form_factor: 'wide',
            label: 'The studio on a laptop',
          },
          {
            src: 'screenshots/narrow.jpg',
            sizes: '780x1688',
            type: 'image/jpeg',
            form_factor: 'narrow',
            label: 'The mood field on a phone',
          },
        ],
        shortcuts: [
          { name: 'Surprise me', short_name: 'Surprise', url: './?surprise' },
          { name: 'Focus', short_name: 'Focus', url: './?mood=deep-focus' },
          { name: 'Sleep', short_name: 'Sleep', url: './?mood=drift-off' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}', 'icons/*.png'],
        // Only the Latin subsets are needed offline; the browser never requests the others for this UI.
        globIgnores: ['**/*-{latin-ext,vietnamese,extra}-*.woff2'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
