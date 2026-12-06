// Wspólne narzędzia, stan i rejestr akcji dla wszystkich ekranów.
import { icon } from './icons.js';
import { settings, ACCENTS } from './store.js';
import { providers } from './providers.js';

export { icon };
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const state = { inbox: [], objectUrls: [], installEvent: null };
/** Rejestr akcji: data-act="nazwa" → ACT.nazwa(el, event). Ekrany dopisują swoje akcje. */
export const ACT = {};

export function applyAccent() {
  const [a, b] = ACCENTS[settings.get().accent] || ACCENTS.fiolet;
  const r = document.documentElement.style;
  r.setProperty('--a1', a); r.setProperty('--a2', b);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = '#07070d';
}
/** Tryb oszczędny: bez rozmycia tła i ciągłych animacji – płynniej na słabszych telefonach. */
export function isLowEnd() {
  return (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4 || matchMedia('(prefers-reduced-motion: reduce)').matches;
}
export function applyPerf() {
  const p = settings.get().perf;
  document.documentElement.classList.toggle('lite', p === 'lite' || (p === 'auto' && isLowEnd()));
}
export function buzz(ms = 12) { if (settings.get().haptics && navigator.vibrate) try { navigator.vibrate(ms); } catch {} }
let toastT;
export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400);
}
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok;
  }
}
export const TARGETS = {
  app: { label: 'czacie w aplikacji', short: 'Czat' },
  grok: { label: 'grok.com', short: 'grok.com', build: (q) => `https://grok.com/?q=${encodeURIComponent(q)}`, home: 'https://grok.com' },
  x: { label: 'Grok na X', short: 'Grok na X', build: (q) => `https://x.com/i/grok?text=${encodeURIComponent(q)}`, home: 'https://x.com/i/grok' }
};
export function currentTarget() {
  const t = settings.get().target;
  return TARGETS[t] ? t : 'app';
}
/** Wyślij tekst: do czatu w aplikacji (domyślnie) albo otwórz Grok w przeglądarce z gotowym pytaniem. */
export async function askGrok(text, forceWeb) {
  text = (text || '').trim();
  if (!text) { toast('Najpierw wpisz lub wybierz tekst'); return; }
  let tk = forceWeb ? (settings.get().target === 'x' ? 'x' : 'grok') : currentTarget();
  if (tk === 'app') { sendToChat(text, true); return; }
  const t = TARGETS[tk];
  const ok = await copy(text);
  buzz(18);
  const long = text.length > 1800;
  toast(ok ? (long ? 'Skopiowano – wklej w Grok' : 'Skopiowano i otwieram Grok…') : 'Otwieram Grok…');
  window.open(long ? t.home : t.build(text), '_blank', 'noopener');
}
/** Przekazuje tekst do pola czatu (opcjonalnie od razu wysyła, jeśli jest skonfigurowany dostawca). */
export function sendToChat(text, autoSend = false) {
  sessionStorage.setItem('gc.chat.pending', JSON.stringify({ text, autoSend: autoSend && !!providers.active() }));
  if (parseHash().path === '') window.dispatchEvent(new Event('gc:pending')); else location.hash = '#/';
}
export function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'przed chwilą';
  if (s < 3600) return Math.floor(s / 60) + ' min temu';
  if (s < 86400) return Math.floor(s / 3600) + ' godz. temu';
  return new Date(ts).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
}
export function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  return { path: path || '', q: new URLSearchParams(qs || '') };
}

/* ---------- sheet (modal) ---------- */
export function openSheet(html, mount) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="scrim"></div><div class="sheet glass" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  requestAnimationFrame(() => root.classList.add('open'));
  const close = () => { root.classList.remove('open'); setTimeout(() => { if (!root.classList.contains('open')) root.innerHTML = ''; }, 260); };
  $('.scrim', root).onclick = close;
  root.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
  mount && mount($('.sheet', root), close);
  return close;
}

/* ---------- dyktowanie (Web Speech API) ---------- */
export const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
export const isDictating = () => !!rec;
export function startDictation(textarea, onState) {
  if (!SR) { toast('Ta przeglądarka nie obsługuje dyktowania'); return; }
  stopDictation();
  rec = new SR();
  rec.lang = 'pl-PL'; rec.continuous = true; rec.interimResults = true;
  const base = textarea.value ? textarea.value.replace(/\s*$/, ' ') : '';
  let finalText = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript + ' '; else interim += r[0].transcript;
    }
    textarea.value = base + finalText + interim;
    textarea.dispatchEvent(new Event('input'));
  };
  rec.onerror = (e) => { toast(e.error === 'not-allowed' ? 'Brak zgody na mikrofon' : 'Dyktowanie: ' + e.error); onState(false); };
  rec.onend = () => { rec = null; onState(false); };
  try { rec.start(); onState(true); buzz(20); } catch { onState(false); }
}
export function stopDictation() { if (rec) { try { rec.stop(); } catch {} rec = null; } }

/** Użycie zapisanego prompta: niedokończony (kończy się „:” lub nową linią) trafia do pola tekstowego, pełny – od razu do celu. */
import { prompts, draft } from './store.js';
export function usePrompt(id) {
  const a = prompts.get(); const p = a.find((x) => x.id === id); if (!p) return;
  p.uses = (p.uses || 0) + 1; prompts.set(a);
  const unfinished = /[:\n]\s*$/.test(p.text) || /```\s*$/.test(p.text);
  if (currentTarget() === 'app') { sendToChat(p.text, !unfinished); if (unfinished) toast('Dopisz treść i wyślij'); return; }
  if (unfinished) { draft.set(p.text); location.hash = '#/compose'; toast('Dopisz treść i wyślij do Grok'); }
  else askGrok(p.text);
}
ACT['p-use'] = (el) => usePrompt(el.dataset.id);
