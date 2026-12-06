import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const sha = (() => { try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'dev'; } })();
const ver = JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).version;
const APP_VERSION = `v${ver} · ${sha} · ${new Date().toISOString().slice(0, 10)}`;

const base = process.env.BASE_PATH || '/grok-companion/';

// Wstawia CSS bezpośrednio do index.html (brak żądania blokującego renderowanie).
const inlineCss = () => ({
  name: 'inline-css', apply: 'build', enforce: 'post',
  generateBundle(_, bundle) {
    const html = bundle['index.html']; if (!html) return;
    for (const [k, f] of Object.entries(bundle)) {
      if (!k.endsWith('.css')) continue;
      const tag = new RegExp(`<link rel="stylesheet"[^>]*href="[^"]*${f.fileName.replace(/[.]/g, '\\.')}"[^>]*>`);
      if (!tag.test(html.source)) continue;
      html.source = html.source.replace(tag, () => `<style>${f.source}</style>`);
      // plik CSS zostaje w bundlu – leniwe moduły mogą go referencjonować przy preloadzie
    }
  }
});

export default defineConfig({
  base,
  define: { APP_VERSION: JSON.stringify(APP_VERSION) },
  build: { target: 'es2020' },
  plugins: [
    inlineCss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      injectRegister: false,
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'], globIgnores: ['screens/**', 'icons/icon-512.png'] },
      manifest: {
        name: 'Grok Companion',
        short_name: 'Grok Companion',
        description: 'Czat z modelami Grok (API xAI) i innymi, skróty do Groka, biblioteka promptów, dyktowanie i skrzynka udostępniania.',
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
          { name: 'Nowy czat', short_name: 'Czat', url: base + '#/?new=1', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Dyktuj prompt', short_name: 'Dyktuj', url: base + '#/compose?mic=1', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Biblioteka promptów', short_name: 'Prompty', url: base + '#/prompts', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Skrzynka', short_name: 'Skrzynka', url: base + '#/inbox', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] }
        ],
        screenshots: [
          { src: 'screens/chat.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Czat z modelami Grok' },
          { src: 'screens/home.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Skróty i szybkie akcje' },
          { src: 'screens/prompts.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Biblioteka promptów' }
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
