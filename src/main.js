import './style.css';
import { $, ACT, state, icon, buzz, applyAccent, applyPerf, stopDictation, parseHash, toast } from './core.js';
import { listInbox, addInbox } from './idb.js';
import { flushBotQueue } from './bot.js';
import { startReplies } from './replies.js';
import chatScreen from './screens/chat.js'; // pierwszy ekran – bez dodatkowego żądania

/* Ekrany ładowane leniwie (osobne pliki JS) – szybszy pierwszy start. */
const ROUTES = {
  '': { title: 'Czat', ic: 'message-square', load: async () => ({ default: chatScreen }) },
  home: { title: 'Skróty', ic: 'grid', load: () => import('./screens/home.js') },
  prompts: { title: 'Prompty', ic: 'bookmark', load: () => import('./screens/prompts.js') },
  inbox: { title: 'Skrzynka', ic: 'inbox', load: () => import('./screens/inbox.js') },
  settings: { title: 'Ustawienia', ic: 'sliders', load: () => import('./screens/settings.js') },
  compose: { title: 'Dyktuj', ic: 'mic', load: () => import('./screens/compose.js'), hidden: true }
};
const view = $('#view');
const loaded = new Map();
let current = null;

async function load(path) {
  if (!loaded.has(path)) {
    const m = (await ROUTES[path].load()).default;
    Object.assign(ACT, m.actions || {});
    loaded.set(path, m);
  }
  return loaded.get(path);
}
let seq = 0;
export async function route() {
  const my = ++seq;
  stopDictation();
  const { path: p, q } = parseHash();
  const path = p in ROUTES ? p : '';
  renderTabs(path);
  const [screen, inbox] = await Promise.all([load(path), listInbox().catch(() => [])]);
  if (my !== seq) return;
  state.inbox = inbox;
  current?.unmount?.();
  state.objectUrls.forEach(URL.revokeObjectURL); state.objectUrls = [];
  document.body.dataset.screen = path || 'chat';
  const html = await screen.render(q);
  if (my !== seq) return;
  view.classList.remove('in');
  view.innerHTML = html;
  requestAnimationFrame(() => view.classList.add('in'));
  current = screen;
  screen.mount?.(q);
  renderTabs(path);
  if (!screen.keepScroll) window.scrollTo(0, 0);
}
export function renderTabs(active) {
  $('#tabs').innerHTML = Object.entries(ROUTES).filter(([, r]) => !r.hidden).map(([k, r]) => {
    const n = k === 'inbox' && state.inbox.length ? `<b class="badge">${state.inbox.length > 9 ? '9+' : state.inbox.length}</b>` : '';
    return `<a href="#/${k}" class="tab ${k === active ? 'on' : ''}" aria-label="${r.title}"${k === active ? ' aria-current="page"' : ''}>
      <span class="ti">${icon(r.ic, 22)}${n}</span><span class="tl">${r.title}</span></a>`;
  }).join('');
}
ACT.__route = route;
window.addEventListener('hashchange', route);

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (fn) { buzz(8); fn(el, e); }
});

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); state.installEvent = e; window.dispatchEvent(new Event('gc:install')); });
window.addEventListener('appinstalled', () => { state.installEvent = null; toast('Zainstalowano Grok Companion'); });

// Awaryjne przyjęcie udostępnienia przez GET (?title=&text=&url=).
async function handleQueryShare() {
  const p = new URLSearchParams(location.search);
  const text = p.get('text') || '', url = p.get('url') || '', title = p.get('title') || '';
  if (!(text || url || title)) return;
  await addInbox({ kind: url || /https?:\/\/\S+/.test(text) ? 'link' : 'text', title, text, url: url || (text.match(/https?:\/\/\S+/) || [''])[0] });
  history.replaceState(null, '', location.pathname + '#/inbox?shared=1');
}

applyAccent();
applyPerf();
handleQueryShare().finally(route);
async function tryFlush() {
  try {
    const r = await flushBotQueue();
    if (r.sent) { const { toast } = await import('./core.js'); toast(r.sent === 1 ? 'Wysłano 1 oczekującą wiadomość do Grok Bota' : `Wysłano ${r.sent} oczekujące wiadomości do Grok Bota`); }
  } catch (e) { /* pokaż przy następnej okazji */ }
}
addEventListener('online', tryFlush);
addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tryFlush(); });
setTimeout(tryFlush, 800);
startReplies();


// Service Worker (offline + share target). Rejestrowany po załadowaniu, żeby nie spowalniać startu.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js', { scope: import.meta.env.BASE_URL }).catch(() => {}));
}
// Po starcie, w wolnej chwili, dociągnij pozostałe ekrany (natychmiastowe przełączanie zakładek).
(window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => Object.keys(ROUTES).forEach((k) => ROUTES[k].load()), { timeout: 4000 });
