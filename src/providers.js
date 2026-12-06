// Dostawcy zgodni z OpenAI Chat Completions + przechowywanie kluczy API (tylko na urządzeniu).
// Opcjonalne szyfrowanie kluczy PIN-em: PBKDF2 (SHA-256, 250 000 iteracji) → AES-GCM 256 (WebCrypto).
import { read, write } from './store.js';
import { uid } from './idb.js';

export const PRESETS = {
  xai: { name: 'xAI · Grok', baseUrl: 'https://api.x.ai/v1', model: 'grok-4.7', models: ['grok-4.7', 'grok-4.3', 'grok-4.20-0309-non-reasoning', 'grok-4.20-0309-reasoning'], vision: true, keyUrl: 'https://console.x.ai' },
  openai: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: '', models: [], vision: true, keyUrl: 'https://platform.openai.com/api-keys' },
  openrouter: { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: '', models: [], vision: false, keyUrl: 'https://openrouter.ai/keys' },
  groq: { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: '', models: [], vision: false, keyUrl: 'https://console.groq.com/keys' },
  mistral: { name: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', model: '', models: [], vision: false, keyUrl: 'https://console.mistral.ai/api-keys' },
  custom: { name: 'Własny (zgodny z OpenAI)', baseUrl: '', model: '', models: [], vision: false, keyUrl: '' }
};

const KP = 'gc.providers';
const KPIN = 'gc.pin';
const data = () => read(KP, { list: [], active: null });
const save = (d) => write(KP, d);

export const providers = {
  list: () => data().list,
  get: (id) => data().list.find((p) => p.id === id),
  active() { const d = data(); return d.list.find((p) => p.id === d.active) || d.list[0] || null; },
  setActive(id) { const d = data(); d.active = id; save(d); },
  upsert(p) {
    const d = data(); const i = d.list.findIndex((x) => x.id === p.id);
    if (i >= 0) d.list[i] = p; else { p.id = p.id || uid(); d.list.push(p); }
    if (!d.active) d.active = p.id; save(d); return p;
  },
  remove(id) { const d = data(); d.list = d.list.filter((p) => p.id !== id); if (d.active === id) d.active = d.list[0]?.id || null; save(d); },
  setModel(id, model) { const d = data(); const p = d.list.find((x) => x.id === id); if (p) { p.model = model; save(d); } }
};

/* ---------- PIN / szyfrowanie ---------- */
let unlocked = null; // CryptoKey trzymany tylko w pamięci
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function derive(pin, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(key, text) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text))) }; }
async function open(key, box) { return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct))); }

export const pin = {
  enabled: () => !!read(KPIN, null),
  isUnlocked: () => !!unlocked,
  lock() { unlocked = null; },
  async unlock(p) {
    const cfg = read(KPIN, null); if (!cfg) return true;
    const k = await derive(p, unb64(cfg.salt));
    try { if ((await open(k, cfg.check)) !== 'ok') return false; } catch { return false; }
    unlocked = k; return true;
  },
  async enable(p) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const k = await derive(p, salt);
    const d = data();
    for (const pr of d.list) if (pr.key && pr.key.plain !== undefined) pr.key = { box: await seal(k, pr.key.plain) };
    save(d);
    const bot = read('gc.bot', null);
    if (bot?.secret?.plain !== undefined) { bot.secret = { box: await seal(k, bot.secret.plain) }; write('gc.bot', bot); }
    write(KPIN, { salt: b64(salt), check: await seal(k, 'ok') }); unlocked = k;
  },
  async disable() {
    if (!unlocked) throw new Error('LOCKED');
    const d = data();
    for (const pr of d.list) if (pr.key && pr.key.box) pr.key = { plain: await open(unlocked, pr.key.box) };
    save(d);
    const bot = read('gc.bot', null);
    if (bot?.secret?.box) { bot.secret = { plain: await open(unlocked, bot.secret.box) }; write('gc.bot', bot); }
    localStorage.removeItem(KPIN); unlocked = null;
  }
};

/** Zwraca klucz API dostawcy. Rzuca 'LOCKED', gdy klucze są zaszyfrowane PIN-em i aplikacja jest zablokowana. */
export async function getKey(p) {
  if (!p || !p.key) return '';
  if (p.key.plain !== undefined) return p.key.plain;
  if (!unlocked) throw new Error('LOCKED');
  return open(unlocked, p.key.box);
}
export async function packKey(plain) {
  if (!plain) return null;
  if (pin.enabled()) { if (!unlocked) throw new Error('LOCKED'); return { box: await seal(unlocked, plain) }; }
  return { plain };
}
export const maskKey = (p) => (p.key ? (p.key.box ? '•••• zaszyfrowany PIN-em' : '••••' + p.key.plain.slice(-4)) : 'brak klucza');
