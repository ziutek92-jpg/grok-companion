import { $, esc, icon, state, ACT, toast, buzz, openSheet, askGrok, currentTarget, TARGETS, copy } from '../core.js';
import { settings, tiles, prompts } from '../store.js';
import { uid } from '../idb.js';

const rerender = () => ACT.__route();
function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Dobrej nocy' : h < 12 ? 'Dzień dobry' : h < 18 ? 'Cześć' : 'Dobry wieczór';
}
function render() {
  const s = settings.get();
  const favs = prompts.get().filter((p) => p.fav);
  const date = new Date().toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
  const tk = currentTarget();
  return `
  <header class="top">
    <div><p class="eyebrow">${esc(date.charAt(0).toUpperCase() + date.slice(1))}</p><h1>${greeting()}${s.name ? ', ' + esc(s.name) : ''} <span class="wave">👋</span></h1></div>
    <a class="avatar" href="#/settings" aria-label="Ustawienia"><span>${icon('zap', 22)}</span></a>
  </header>
  <section class="hero glass">
    <div class="hero-glow"></div>
    <p class="hero-t">Zapytaj Groka</p>
    <form id="quick" class="quick">
      <input id="q" type="text" enterkeyhint="send" placeholder="Co chcesz wiedzieć?" autocomplete="off" aria-label="Pytanie" />
      <button type="button" class="round" data-act="dictate" aria-label="Dyktuj">${icon('mic', 20)}</button>
      <button type="submit" class="round primary" aria-label="Wyślij">${icon('send', 20)}</button>
    </form>
    <p class="hint">${tk === 'app' ? 'Wyśle pytanie do <b>czatu w aplikacji</b> (modele Grok przez API xAI).' : `Otworzy <b>${esc(TARGETS[tk].label)}</b> z gotowym pytaniem (kopia trafia też do schowka).`}</p>
  </section>
  <div class="sec-h"><h2>Szybkie skróty</h2><button class="link" data-act="edit-tiles">Edytuj</button></div>
  <section class="tiles">
    ${tiles.get().map((t) => `
      <button class="tile glass hue${t.hue % 6}" data-act="tile" data-id="${t.id}">
        <span class="t-ic">${icon(t.icon || 'globe', 24)}</span>
        <span class="t-l">${esc(t.label)}</span><span class="t-s">${esc(t.sub || '')}</span>
        <span class="t-go">${icon('external-link', 16)}</span>
      </button>`).join('')}
  </section>
  <div class="sec-h"><h2>Akcje</h2></div>
  <section class="actions">
    <button class="action glass" data-act="paste-ask"><span class="a-ic">${icon('clipboard', 22)}</span><span><b>Schowek → czat</b><small>Wyślij to, co skopiowałeś</small></span></button>
    <a class="action glass" href="#/compose?mic=1"><span class="a-ic">${icon('mic', 22)}</span><span><b>Dyktuj dłuższy tekst</b><small>Mów po polsku, my wpiszemy</small></span></a>
    <a class="action glass" href="#/inbox"><span class="a-ic">${icon('inbox', 22)}</span><span><b>Skrzynka</b><small>${state.inbox.length ? state.inbox.length + ' udostępnionych' : 'Udostępniaj tu z innych aplikacji'}</small></span></a>
  </section>
  <div class="sec-h"><h2>Ulubione prompty</h2><a class="link" href="#/prompts">Wszystkie</a></div>
  <section class="rail">
    ${favs.length ? favs.map((p) => `
      <article class="pcard glass">
        <h3>${esc(p.title)}</h3><p>${esc(p.text.trim().slice(0, 90))}</p>
        <div class="row"><button class="chip" data-act="p-use" data-id="${p.id}">${icon('send', 14)} Użyj</button><button class="chip ghost" data-act="p-copy" data-id="${p.id}" aria-label="Kopiuj prompt">${icon('copy', 14)}</button></div>
      </article>`).join('') : `<p class="empty-s">Oznacz prompty gwiazdką, a pojawią się tutaj.</p>`}
  </section>
  <div id="install-slot"></div>`;
}
function updateInstallSlot() {
  const slot = $('#install-slot'); if (!slot) return;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) { slot.innerHTML = ''; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const ev = state.installEvent;
  slot.innerHTML = `<section class="install glass"><span class="a-ic">${icon('smartphone', 22)}</span>
    <div><b>Zainstaluj na telefonie</b><small>${ios ? 'Safari → Udostępnij → „Dodaj do ekranu początkowego”.' : ev ? 'Działa offline, jak zwykła aplikacja.' : 'Menu przeglądarki → „Zainstaluj aplikację” / „Dodaj do ekranu głównego”.'}</small></div>
    ${ev ? `<button class="chip primary" data-act="install">Instaluj</button>` : ''}</section>`;
}
function mount() {
  $('#quick').onsubmit = (e) => { e.preventDefault(); askGrok($('#q').value); };
  updateInstallSlot();
  window.addEventListener('gc:install', updateInstallSlot);
}
function unmount() { window.removeEventListener('gc:install', updateInstallSlot); }

const ICON_CHOICES = ['zap', 'message-circle', 'image', 'globe', 'cpu', 'compass', 'camera', 'file-text', 'bookmark', 'star'];
function tileSheet() {
  let list = tiles.get().map((t) => ({ ...t }));
  const draw = (sh) => {
    $('#tl', sh).innerHTML = list.map((t, i) => `
      <div class="trow glass"><span class="t-ic sm">${icon(t.icon, 18)}</span>
        <div class="tf"><input data-i="${i}" data-f="label" value="${esc(t.label)}" placeholder="Nazwa" aria-label="Nazwa" /><input data-i="${i}" data-f="url" value="${esc(t.url)}" placeholder="https://… lub link aplikacji" inputmode="url" aria-label="Link" /></div>
        <button class="star" data-del="${i}" aria-label="Usuń skrót">${icon('trash-2', 18)}</button></div>`).join('');
  };
  openSheet(`<h2>Skróty</h2><p class="hint">Dodaj własne linki – np. adres swojego Grok Bota lub link głęboki aplikacji.</p>
    <div id="tl" class="tlist"></div>
    <div class="row"><button class="chip" id="tadd">${icon('plus', 14)} Dodaj skrót</button></div>
    <div class="row end"><button class="chip" data-close>Anuluj</button><button class="chip primary" id="tsave">${icon('save', 14)} Zapisz</button></div>`,
  (sh, close) => {
    draw(sh);
    sh.addEventListener('input', (e) => { const d = e.target.dataset; if (d.f) list[+d.i][d.f] = e.target.value; });
    sh.addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (b) { list.splice(+b.dataset.del, 1); draw(sh); } });
    $('#tadd', sh).onclick = () => { list.push({ id: uid(), label: '', sub: 'własny', url: '', icon: ICON_CHOICES[list.length % ICON_CHOICES.length], hue: list.length }); draw(sh); };
    $('#tsave', sh).onclick = () => {
      list = list.filter((t) => t.label.trim()).map((t) => ({ ...t, sub: t.url ? t.url.replace(/^https?:\/\//, '').slice(0, 28) : 'ustaw własny link' }));
      tiles.set(list); close(); toast('Zapisano skróty'); rerender();
    };
  });
}

export default {
  render, mount, unmount,
  actions: {
    tile(el) {
      const t = tiles.get().find((x) => x.id === el.dataset.id); if (!t) return;
      if (!t.url) { tileSheet(); toast('Wpisz link do swojego Grok Bota'); return; }
      buzz(); window.open(t.url, '_blank', 'noopener');
    },
    'edit-tiles': () => tileSheet(),
    dictate() { location.hash = '#/compose?mic=1'; },
    async 'paste-ask'() {
      try { const t = await navigator.clipboard.readText(); if (!t.trim()) return toast('Schowek jest pusty'); askGrok(t); }
      catch { toast('Brak dostępu do schowka – wklej ręcznie'); location.hash = '#/'; }
    },
    async install() { const ev = state.installEvent; if (ev) { ev.prompt(); await ev.userChoice; state.installEvent = null; updateInstallSlot(); } },
    async 'p-copy'(el) { const p = prompts.get().find((x) => x.id === el.dataset.id); toast((await copy(p.text)) ? 'Skopiowano prompt' : 'Nie udało się skopiować'); }
  }
};
