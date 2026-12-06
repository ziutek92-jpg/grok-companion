/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { addInbox } from './idb.js';

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

const base = new URL(self.registration.scope).pathname;
registerRoute(new NavigationRoute(createHandlerBoundToURL(base + 'index.html')));

// Odbiór treści udostępnionych z innych aplikacji (Web Share Target, Android/Chrome).
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname === base + 'share-target') {
    event.respondWith((async () => {
      try {
        const form = await event.request.formData();
        const title = (form.get('title') || '').toString();
        const text = (form.get('text') || '').toString();
        const link = (form.get('url') || '').toString();
        const files = form.getAll('media').filter((f) => f && f.size);
        for (const f of files) {
          if (f.type.startsWith('image/')) {
            await addInbox({ kind: 'image', title: title || f.name, blob: f, mime: f.type });
          } else {
            await addInbox({ kind: 'text', title: title || f.name, text: await f.text() });
          }
        }
        if (title || text || link) {
          // Wiele aplikacji wkleja link do pola „text” – wykryj to.
          let u = link;
          if (!u) { const m = text.match(/https?:\/\/\S+/); if (m) u = m[0]; }
          await addInbox({ kind: u ? 'link' : 'text', title, text, url: u });
        }
      } catch (e) { /* ignoruj – wróć do aplikacji */ }
      return Response.redirect(base + '#/inbox?shared=1', 303);
    })());
  }
});

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (all[0]) return all[0].focus();
    return self.clients.openWindow(self.registration.scope);
  })());
});
