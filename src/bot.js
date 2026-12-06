// Most do Grok Bota: POST na webhook rutyny. Odpowiedź pojawia się w czacie Grok Bota, nie tutaj.
// Sekret i URL trzymane tylko na urządzeniu (PIN jak klucze API). Kolejka offline w localStorage.
import { read, write } from './store.js';
import { getKey, packKey, pin } from './providers.js';

export const DEFAULT_BOT_URL = 'https://api2.cursor.sh/automations/webhook/367858d7-3020-54e2-ad9d-fff4ce8f220e';
export const BOT_OK = 'Wysłano do Grok Bota. Odpowiedź wróci tutaj, w aplikacji.';
const CORS_MSG = 'Przeglądarka blokuje bezpośrednie połączenie z webhookiem (brak nagłówka CORS). Wklej adres swojego Cloudflare Workera w polu „Proxy” (plik proxy/cloudflare-worker.js w repozytorium) albo wyślij, gdy będziesz online przez proxy.';
const KB = 'gc.bot';
const KQ = 'gc.bot.queue';

export const bot = {
  get: () => ({ url: DEFAULT_BOT_URL, secret: null, proxy: 'https://gc-proxy.ziutek92.workers.dev', ...read(KB, {}) }),
  set: (p) => write(KB, { ...bot.get(), ...p }),
  ready: () => !!bot.get().secret
};

/* ---------- skrzynka odpowiedzi (Worker /inbox) ---------- */
const KI = 'gc.bot.inbox';
const KP = 'gc.bot.pending';
const ALPHA = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function rnd(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, (x) => ALPHA[x % 62]).join(''); }
/** Prywatny identyfikator skrzynki tego urządzenia (nieodgadywalny, tworzony raz). */
export function inboxId() {
  let v = localStorage.getItem(KI);
  if (!v || v.length < 20) { v = rnd(32); localStorage.setItem(KI, v); }
  return v;
}
export const PENDING_MAX = 30 * 60 * 1000;
export const pending = {
  list: () => read(KP, []).filter((p) => Date.now() - p.ts < 24 * 3600 * 1000),
  active: () => pending.list().filter((p) => Date.now() - p.ts < PENDING_MAX),
  has: (id) => pending.active().some((p) => p.id === id),
  add: (p) => write(KP, [...pending.list(), p].slice(-100)),
  remove: (id) => write(KP, pending.list().filter((p) => p.id !== id)),
  chatOf: (id) => pending.list().find((p) => p.id === id)?.chatId || null
};
export const newMsgId = () => Date.now().toString(36) + rnd(8);
export function proxyBase() { return (bot.get().proxy || '').trim().replace(/\/+$/, ''); }

export async function botSecret() {
  const b = bot.get();
  if (!b.secret) return '';
  return getKey({ key: b.secret });
}

const queue = {
  list: () => read(KQ, []),
  save: (v) => write(KQ, v),
  add(payload) { const q = queue.list(); q.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ts: Date.now(), payload }); queue.save(q); },
  remove(id) { queue.save(queue.list().filter((x) => x.id !== id)); }
};
export const botQueue = queue;

function target(b) {
  const url = (b.url || DEFAULT_BOT_URL).trim();
  const proxy = (b.proxy || '').trim();
  if (!proxy) return { url, headers: {} };
  return { url: proxy, headers: { 'X-GC-Target': url } };
}

async function postOnce(payload, { secret } = {}) {
  const b = bot.get();
  const key = secret !== undefined ? secret : await botSecret();
  if (!key) throw new Error('Brak sekretu mostu. Wklej go w Ustawieniach → Grok Bot.');
  const t = target(b);
  if (!t.url) throw new Error('Podaj adres webhooka.');
  let res;
  try {
    res = await fetch(t.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, ...t.headers },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    throw new Error(offline ? 'OFFLINE' : CORS_MSG);
  }
  if (!res.ok) {
    let msg = res.statusText;
    try { const j = await res.json(); msg = j.message || j.error || JSON.stringify(j); } catch {}
    if (res.status === 401 || res.status === 403) throw new Error('Nieprawidłowy sekret mostu (' + res.status + '). ' + msg);
    throw new Error('Webhook zwrócił ' + res.status + ': ' + String(msg).slice(0, 220));
  }
}

/** Wysyła tekst do Grok Bota. W trybie offline wrzuca do kolejki. Zwraca { queued } albo rzuca błąd. */
export async function sendToBot({ text, title, links, chatId }, { test } = {}) {
  text = (text || '').trim();
  if (!text) throw new Error('Nie ma czego wysłać.');
  const id = newMsgId();
  const payload = { source: 'grok-companion', text, inbox: inboxId(), id, sent_at: Date.now() };
  const px = proxyBase();
  if (px) payload.reply_url = px + '/reply';
  const track = () => { if (!test && px) { pending.add({ id, chatId: chatId || null, ts: Date.now() }); window.dispatchEvent(new Event('gc:pending')); } };
  if (title) payload.title = title;
  if (links && links.length) payload.links = links;
  if (test) payload.test = true;
  if (typeof navigator !== 'undefined' && !navigator.onLine) { queue.add(payload); track(); return { queued: true, id }; }
  try {
    await postOnce(payload);
    track();
    return { queued: false, id };
  } catch (e) {
    if (e.message === 'OFFLINE' || (e.message === CORS_MSG && typeof navigator !== 'undefined' && !navigator.onLine)) {
      queue.add(payload); track(); return { queued: true, id };
    }
    // Sieciowy błąd (w tym CORS) przy online – nie kolejkuj w nieskończoność bez proxy.
    if (e.message === 'OFFLINE') { queue.add(payload); track(); return { queued: true, id }; }
    throw e;
  }
}

export async function flushBotQueue() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return { sent: 0, left: queue.list().length };
  if (pin.enabled() && !pin.isUnlocked()) return { sent: 0, left: queue.list().length, locked: true };
  let sent = 0;
  for (const item of [...queue.list()]) {
    try { await postOnce(item.payload); queue.remove(item.id); sent++; }
    catch (e) {
      if (e.message === 'OFFLINE' || e.message === CORS_MSG) break;
      // Błąd autoryzacji / walidacji – zostaw w kolejce, przerwij.
      throw e;
    }
  }
  return { sent, left: queue.list().length };
}

export { packKey };
export const CORS_HINT = CORS_MSG;
