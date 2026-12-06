import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const base = process.env.BASE_PATH || '/grok-companion/';

export default defineConfig({
  base,
  build: { target: 'es2020' },
  plugins: [
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      injectRegister: false,
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'] },
      manifest: {
        name: 'Grok Companion',
        short_name: 'Grok Companion',
        description: 'Towarzysz Grok / Grok Bot na telefonie: skróty, biblioteka promptów, dyktowanie i skrzynka udostępniania.',
        lang: 'pl',
        start_url: base,
        scope: base,
        id: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#07070d',
        theme_color: '#07070d',
        categories: ['productivity', 'utilities'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        shortcuts: [
          { name: 'Dyktuj prompt', short_name: 'Dyktuj', url: base + '#/compose?mic=1', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Biblioteka promptów', short_name: 'Prompty', url: base + '#/prompts', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Skrzynka', short_name: 'Skrzynka', url: base + '#/inbox', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] }
        ],
        share_target: {
          action: base + 'share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
            files: [{ name: 'media', accept: ['image/*', 'text/plain'] }]
          }
        }
      }
    })
  ]
});
