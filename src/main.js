import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { icon } from './icons.js';
import { settings, tiles, prompts, draft, ACCENTS, exportAll, importAll, resetAll } from './store.js';
import { uid, addInbox, listInbox, delInbox, clearInbox } from './idb.js';

registerSW({ immediate: true });

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');
let inbox = [];
let objectUrls = [];
let installEvent = null;

function applyAccent() {
  const [a, b] = ACCENTS[settings.get().accent] || ACCENTS.fiolet;
  const r = document.documentElement.style;
  r.setProperty('--a1', a); r.setProperty('--a2', b);
}
function buzz(ms = 12) { if (settings.get().haptics && navigator.vibrate) navigator.vibrate(ms); }
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok;
  }
}
const TARGETS = {
  grok: { label: 'grok.com', build: (q) => `https://grok.com/?q=${encodeURIComponent(q)}`, home: 'https://grok.com' },
  x: { label: 'Grok na X', build: (q) => `https://x.com/i/grok?text=${encodeURIComponent(q)}`, home: 'https://x.com/i/grok' }
};
/** Kopiuje tekst do schowka (zawsze) i otwiera Grok z wstępnie wpisanym pytaniem. */
async function askGrok(text) {
  const t = TARGETS[settings.get().target] || TARGETS.grok;
  text = (text || '').trim();
  if (!text) { toast('Najpierw wpisz lub wybierz tekst'); return; }
  const ok = await copy(text);
  buzz(18);
  const long = text.length > 1800;
  toast(ok ? (long ? 'Skopiowano – wklej w Grok' : 'Skopiowano i otwieram Grok…') : 'Otwieram Grok…');
  window.open(long ? t.home : t.build(text), '_blank', 'noopener');
}
function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'przed chwilą';
  if (s < 3600) return Math.floor(s / 60) + ' min temu';
  if (s < 86400) return Math.floor(s / 3600) + ' godz. temu';
  return new Date(ts).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
}
function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Dobrej nocy' : h < 12 ? 'Dzień dobry' : h < 18 ? 'Cześć' : 'Dobry wieczór';
}

/* ---------- sheet (modal) ---------- */
function openSheet(html, mount) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="scrim"></div><div class="sheet glass" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  requestAnimationFrame(() => root.classList.add('open'));
  const close = () => { root.classList.remove('open'); setTimeout(() => (root.innerHTML = ''), 260); };
  $('.scrim', root).onclick = close;
  root.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
  mount && mount($('.sheet', root), close);
  return close;
}

/* ---------- dictation (Web Speech API) ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function startDictation(textarea, onState) {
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
function stopDictation() { if (rec) { try { rec.stop(); } catch {} rec = null; } }

/* ---------- router ---------- */
const ROUTES = {
  '': { title: 'Start', ic: 'home', render: renderHome },
  prompts: { title: 'Prompty', ic: 'bookmark', render: renderPrompts },
  compose: { title: 'Dyktuj', ic: 'mic', render: renderCompose, center: true },
  inbox: { title: 'Skrzynka', ic: 'inbox', render: renderInbox },
  settings: { title: 'Ustawienia', ic: 'sliders', render: renderSettings }
};
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  return { path: path || '', q: new URLSearchParams(qs || '') };
}
async function route() {
  stopDictation();
  const { path, q } = parseHash();
  const r = ROUTES[path] || ROUTES[''];
  inbox = await listInbox().catch(() => []);
  objectUrls.forEach(URL.revokeObjectURL); objectUrls = [];
  view.classList.remove('in'); void view.offsetWidth;
  view.innerHTML = r.render(q) || view.innerHTML;
  view.classList.add('in');
  r.mount && r.mount(q);
  renderTabs(path in ROUTES ? path : '');
  window.scrollTo(0, 0);
}
function renderTabs(active) {
  $('#tabs').innerHTML = Object.entries(ROUTES).map(([k, r]) => {
    const n = k === 'inbox' && inbox.length ? `<b class="badge">${inbox.length > 9 ? '9+' : inbox.length}</b>` : '';
    return `<a href="#/${k}" class="tab ${r.center ? 'center' : ''} ${k === active ? 'on' : ''}" aria-label="${r.title}">
      <span class="ti">${icon(r.ic, r.center ? 26 : 22)}${n}</span><span class="tl">${r.title}</span></a>`;
  }).join('');
}
window.addEventListener('hashchange', route);

/* ---------- HOME ---------- */
function renderHome() {
  const s = settings.get();
  const favs = prompts.get().filter((p) => p.fav);
  const tl = tiles.get();
  const date = new Date().toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
  const target = TARGETS[s.target];
  ROUTES[''].mount = mountHome;
  return `
  <header class="top">
    <div><p class="eyebrow">${esc(date.charAt(0).toUpperCase() + date.slice(1))}</p><h1>${greeting()}${s.name ? ', ' + esc(s.name) : ''} <span class="wave">👋</span></h1></div>
    <a class="avatar" href="#/settings" aria-label="Ustawienia"><span>${icon('zap', 22)}</span></a>
  </header>

  <section class="hero glass">
    <div class="hero-glow"></div>
    <p class="hero-t">Zapytaj Groka</p>
    <form id="quick" class="quick">
      <input id="q" type="text" inputmode="text" enterkeyhint="send" placeholder="Co chcesz wiedzieć?" autocomplete="off" />
      <button type="button" class="round" data-act="dictate" aria-label="Dyktuj">${icon('mic', 20)}</button>
      <button type="submit" class="round primary" aria-label="Wyślij do Grok">${icon('send', 20)}</button>
    </form>
    <p class="hint">Otworzy <b>${esc(target.label)}</b> z gotowym pytaniem (kopia trafia też do schowka).</p>
  </section>

  <div class="sec-h"><h2>Szybkie skróty</h2><button class="link" data-act="edit-tiles">Edytuj</button></div>
  <section class="tiles">
    ${tl.map((t) => `
      <button class="tile glass hue${t.hue % 6}" data-act="tile" data-id="${t.id}">
        <span class="t-ic">${icon(t.icon || 'globe', 24)}</span>
        <span class="t-l">${esc(t.label)}</span>
        <span class="t-s">${esc(t.sub || '')}</span>
        <span class="t-go">${icon('external-link', 16)}</span>
      </button>`).join('')}
  </section>

  <div class="sec-h"><h2>Akcje</h2></div>
  <section class="actions">
    <button class="action glass" data-act="paste-ask"><span class="a-ic">${icon('clipboard', 22)}</span><span><b>Schowek → Grok</b><small>Wklej to, co skopiowałeś</small></span></button>
    <a class="action glass" href="#/compose?mic=1"><span class="a-ic">${icon('mic', 22)}</span><span><b>Dyktuj prompt</b><small>Mów po polsku, my wpiszemy</small></span></a>
    <a class="action glass" href="#/inbox"><span class="a-ic">${icon('inbox', 22)}</span><span><b>Skrzynka</b><small>${inbox.length ? inbox.length + ' udostępnionych' : 'Udostępniaj tu z innych aplikacji'}</small></span></a>
  </section>

  <div class="sec-h"><h2>Ulubione prompty</h2><a class="link" href="#/prompts">Wszystkie</a></div>
  <section class="rail">
    ${favs.length ? favs.map((p) => `
      <article class="pcard glass">
        <h3>${esc(p.title)}</h3><p>${esc(p.text.trim().slice(0, 90))}</p>
        <div class="row"><button class="chip" data-act="p-use" data-id="${p.id}">${icon('send', 14)} Użyj</button><button class="chip ghost" data-act="p-copy" data-id="${p.id}">${icon('copy', 14)}</button></div>
      </article>`).join('') : `<p class="empty-s">Oznacz prompty gwiazdką, a pojawią się tutaj.</p>`}
  </section>
  <div id="install-slot"></div>`;
}
function mountHome() {
  $('#quick').onsubmit = (e) => { e.preventDefault(); askGrok($('#q').value); };
  updateInstallSlot();
}
function updateInstallSlot() {
  const slot = $('#install-slot'); if (!slot) return;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) { slot.innerHTML = ''; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  slot.innerHTML = `<section class="install glass"><span class="a-ic">${icon('smartphone', 22)}</span>
    <div><b>Zainstaluj na telefonie</b><small>${ios ? 'Safari → Udostępnij → „Dodaj do ekranu początkowego”.' : installEvent ? 'Działa offline, jak zwykła aplikacja.' : 'Menu przeglądarki → „Zainstaluj aplikację” / „Dodaj do ekranu głównego”.'}</small></div>
    ${installEvent ? `<button class="chip primary" data-act="install">Instaluj</button>` : ''}</section>`;
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; updateInstallSlot(); });

/* ---------- PROMPTS ---------- */
let pFilter = { q: '', cat: 'Wszystkie', favOnly: false };
function renderPrompts() {
  ROUTES.prompts.mount = mountPrompts;
  const all = prompts.get();
  const cats = ['Wszystkie', ...new Set(all.map((p) => p.cat).filter(Boolean))];
  return `
  <header class="top"><div><p class="eyebrow">Biblioteka</p><h1>Prompty</h1></div>
    <button class="round primary" data-act="p-new" aria-label="Nowy prompt">${icon('plus', 22)}</button></header>
  <div class="search glass">${icon('search', 18)}<input id="ps" type="search" placeholder="Szukaj promptów…" value="${esc(pFilter.q)}" />
    <button class="star-f ${pFilter.favOnly ? 'on' : ''}" data-act="fav-filter" aria-label="Tylko ulubione">${icon('star', 18)}</button></div>
  <div class="chips" id="pcats">${cats.map((c) => `<button class="chip ${c === pFilter.cat ? 'primary' : ''}" data-act="cat" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  <section id="plist" class="list">${promptList()}</section>`;
}
function promptList() {
  const q = pFilter.q.toLowerCase();
  const list = prompts.get().filter((p) =>
    (pFilter.cat === 'Wszystkie' || p.cat === pFilter.cat) && (!pFilter.favOnly || p.fav) &&
    (!q || (p.title + ' ' + p.text + ' ' + p.cat).toLowerCase().includes(q)));
  if (!list.length) return `<div class="empty glass"><span>${icon('bookmark', 30)}</span><p>Brak promptów. Dodaj pierwszy przyciskiem +</p></div>`;
  return list.sort((a, b) => b.fav - a.fav || (b.uses || 0) - (a.uses || 0)).map((p) => `
    <article class="item glass">
      <div class="item-h"><div><h3>${esc(p.title)}</h3><span class="tag">${esc(p.cat || 'Inne')}</span></div>
        <button class="star ${p.fav ? 'on' : ''}" data-act="p-fav" data-id="${p.id}" aria-label="Ulubiony">${icon('star', 20)}</button></div>
      <p class="item-t">${esc(p.text.trim())}</p>
      <div class="row">
        <button class="chip primary" data-act="p-use" data-id="${p.id}">${icon('send', 14)} Otwórz w Grok</button>
        <button class="chip" data-act="p-edit-in" data-id="${p.id}">${icon('edit-3', 14)} Edytuj tekst</button>
        <button class="chip ghost" data-act="p-copy" data-id="${p.id}" aria-label="Kopiuj">${icon('copy', 14)}</button>
        <button class="chip ghost" data-act="p-edit" data-id="${p.id}" aria-label="Zmień">${icon('edit-2', 14)}</button>
        <button class="chip ghost" data-act="p-del" data-id="${p.id}" aria-label="Usuń">${icon('trash-2', 14)}</button>
      </div>
    </article>`).join('');
}
function mountPrompts() {
  $('#ps').oninput = (e) => { pFilter.q = e.target.value; $('#plist').innerHTML = promptList(); };
}
function promptSheet(p) {
  const isNew = !p || p._new;
  p = p || { id: uid(), title: '', cat: '', text: '', fav: false, uses: 0 };
  openSheet(`
    <h2>${isNew ? 'Nowy prompt' : 'Edytuj prompt'}</h2>
    <label>Tytuł<input id="pt" value="${esc(p.title)}" placeholder="np. Streść artykuł" /></label>
    <label>Kategoria<input id="pc" value="${esc(p.cat)}" placeholder="np. Praca" list="catlist" /></label>
    <datalist id="catlist">${[...new Set(prompts.get().map((x) => x.cat))].map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
    <label>Treść<textarea id="px" rows="7" placeholder="Treść prompta…">${esc(p.text)}</textarea></label>
    <div class="row end"><button class="chip" data-close>Anuluj</button><button class="chip primary" id="psave">${icon('save', 14)} Zapisz</button></div>`,
  (sh, close) => {
    $('#psave', sh).onclick = () => {
      const title = $('#pt', sh).value.trim(), text = $('#px', sh).value;
      if (!title || !text.trim()) { toast('Podaj tytuł i treść'); return; }
      const all = prompts.get(); const next = { ...p, title, cat: $('#pc', sh).value.trim() || 'Inne', text };
      const i = all.findIndex((x) => x.id === p.id);
      i >= 0 ? (all[i] = next) : all.unshift(next);
      prompts.set(all); close(); toast('Zapisano'); route();
    };
  });
}

/* ---------- COMPOSE ---------- */
function renderCompose(q) {
  ROUTES.compose.mount = mountCompose;
  const favs = prompts.get().filter((p) => p.fav).slice(0, 6);
  const target = TARGETS[settings.get().target];
  return `
  <header class="top"><div><p class="eyebrow">Kompozytor</p><h1>Dyktuj i twórz</h1></div></header>
  <section class="composer glass">
    <textarea id="ct" rows="9" placeholder="Napisz lub podyktuj prompt…">${esc(draft.get())}</textarea>
    <div class="c-foot"><span id="cc" class="count">0 znaków</span>
      <button class="chip ghost" data-act="c-clear">${icon('x', 14)} Wyczyść</button></div>
  </section>
  <div class="mic-wrap">
    <button id="mic" class="mic ${SR ? '' : 'off'}" data-act="mic" aria-label="Dyktuj"><span class="ring"></span><span class="ring r2"></span>${icon('mic', 34)}</button>
    <p id="mic-h" class="hint">${SR ? 'Dotknij i mów po polsku' : 'Dyktowanie niedostępne w tej przeglądarce (użyj Chrome / Safari)'}</p>
  </div>
  ${favs.length ? `<div class="chips tight">${favs.map((p) => `<button class="chip" data-act="c-ins" data-id="${p.id}">+ ${esc(p.title)}</button>`).join('')}</div>` : ''}
  <div class="dock">
    <button class="chip big primary" data-act="c-ask">${icon('send', 18)} Otwórz w ${esc(target.label)}</button>
    <button class="chip big" data-act="c-copy">${icon('copy', 18)} Kopiuj</button>
    <button class="chip big" data-act="c-save">${icon('bookmark', 18)} Jako prompt</button>
    <button class="chip big" data-act="c-inbox">${icon('inbox', 18)} Do skrzynki</button>
  </div>`;
}
function mountCompose(q) {
  const ta = $('#ct'), cc = $('#cc');
  const upd = () => { cc.textContent = ta.value.length + ' znaków'; draft.set(ta.value); };
  ta.oninput = upd; upd();
  if (q.get('mic') === '1' && SR) setTimeout(() => $('#mic').click(), 350);
}
function micState(on) {
  const m = $('#mic'); if (!m) return;
  m.classList.toggle('live', on);
  $('#mic-h').textContent = on ? 'Słucham… dotknij, aby zakończyć' : 'Dotknij i mów po polsku';
}

/* ---------- INBOX ---------- */
function renderInbox(q) {
  ROUTES.inbox.mount = mountInbox;
  const items = inbox.map((it) => {
    let body = '';
    if (it.kind === 'image' && it.blob) { const u = URL.createObjectURL(it.blob); objectUrls.push(u); body = `<img class="thumb" src="${u}" alt="" />`; }
    else body = `<p class="item-t">${esc((it.text || it.url || '').trim().slice(0, 400))}</p>`;
    const ic = it.kind === 'image' ? 'image' : it.kind === 'link' ? 'link' : it.kind === 'clip' ? 'clipboard' : 'file-text';
    const label = { image: 'Obraz', link: 'Link', clip: 'Schowek', text: 'Tekst' }[it.kind] || 'Tekst';
    return `<article class="item glass">
      <div class="item-h"><div class="kind">${icon(ic, 16)}<span>${label} · ${ago(it.ts)}</span></div>
      <button class="star" data-act="i-del" data-id="${it.id}" aria-label="Usuń">${icon('trash-2', 18)}</button></div>
      ${it.title ? `<h3>${esc(it.title)}</h3>` : ''}${body}
      <div class="row">
        ${it.kind !== 'image' ? `<button class="chip primary" data-act="i-ask" data-id="${it.id}">${icon('send', 14)} Zapytaj Groka</button>
        <button class="chip" data-act="i-use" data-id="${it.id}">${icon('edit-3', 14)} Do kompozytora</button>
        <button class="chip ghost" data-act="i-copy" data-id="${it.id}">${icon('copy', 14)}</button>` :
        `<button class="chip primary" data-act="i-share" data-id="${it.id}">${icon('share-2', 14)} Udostępnij dalej</button>
         <button class="chip" data-act="i-open-grok">${icon('external-link', 14)} Otwórz Grok (dołącz ręcznie)</button>`}
      </div></article>`;
  }).join('');
  return `
  <header class="top"><div><p class="eyebrow">Udostępnione i wklejone</p><h1>Skrzynka</h1></div>
    ${inbox.length ? `<button class="round" data-act="i-clear" aria-label="Wyczyść">${icon('trash-2', 20)}</button>` : ''}</header>
  <div class="row spread"><button class="chip big" data-act="i-paste">${icon('clipboard', 18)} Wklej ze schowka</button>
    <button class="chip big" data-act="i-note">${icon('plus', 18)} Nowa notatka</button></div>
  ${q.get('shared') ? `<div class="banner glass">${icon('check', 18)} Dodano udostępnioną treść</div>` : ''}
  <section class="list">${items || `<div class="empty glass"><span>${icon('inbox', 34)}</span>
    <h3>Pusto</h3><p>Na Androidzie (Chrome, po zainstalowaniu aplikacji) wybierz w dowolnej aplikacji <b>Udostępnij → Grok Companion</b> – tekst, link lub obraz trafi tutaj.</p>
    <p class="muted">iOS nie obsługuje udostępniania do aplikacji webowych – użyj „Wklej ze schowka”.</p></div>`}</section>`;
}
function mountInbox(q) { if (q.get('shared')) history.replaceState(null, '', location.pathname + '#/inbox'); }
const itemText = (it) => [it.title, it.text, it.url && !(it.text || '').includes(it.url) ? it.url : ''].filter(Boolean).join('\n').trim();

/* ---------- SETTINGS ---------- */
function renderSettings() {
  ROUTES.settings.mount = mountSettings;
  const s = settings.get();
  return `
  <header class="top"><div><p class="eyebrow">Personalizacja</p><h1>Ustawienia</h1></div></header>
  <section class="card glass"><h3>Kolor akcentu</h3>
    <div class="swatches">${Object.entries(ACCENTS).map(([k, [a, b]]) => `<button class="sw ${k === s.accent ? 'on' : ''}" data-act="accent" data-k="${k}" style="--x:${a};--y:${b}" aria-label="${k}"></button>`).join('')}</div></section>
  <section class="card glass"><h3>Twoje imię</h3><input id="nm" value="${esc(s.name)}" placeholder="Pojawi się w powitaniu" /></section>
  <section class="card glass"><h3>Domyślny cel „Otwórz w Grok”</h3>
    <div class="seg"><button class="${s.target === 'grok' ? 'on' : ''}" data-act="target" data-k="grok">grok.com</button><button class="${s.target === 'x' ? 'on' : ''}" data-act="target" data-k="x">Grok na X</button></div>
    <p class="hint">Aplikacja otwiera zwykły link. Jeśli masz zainstalowanego Groka, telefon może otworzyć go w aplikacji – zależy od systemu.</p></section>
  <section class="card glass row spread"><div><h3>Wibracje</h3><p class="hint">Delikatne potwierdzenia dotyku</p></div>
    <button class="switch ${s.haptics ? 'on' : ''}" data-act="haptics" aria-label="Wibracje"><i></i></button></section>
  <section class="card glass"><h3>Dane</h3><p class="hint">Wszystko jest zapisane tylko na tym telefonie (localStorage / IndexedDB). Brak serwera i kont.</p>
    <div class="row"><button class="chip" data-act="export">${icon('download', 14)} Eksport</button><button class="chip" data-act="import">${icon('upload', 14)} Import</button><button class="chip danger" data-act="reset">${icon('trash-2', 14)} Resetuj</button></div>
    <input type="file" id="imp" accept="application/json" hidden /></section>
  <section class="card glass about"><h3>O aplikacji</h3>
    <p class="hint">Grok Companion v1.0 · licencja MIT. Niezależny projekt – nie jest oficjalną aplikacją xAI. Zbudowano z Vite, vite-plugin-pwa i ikon Feather (wszystkie MIT).</p>
    <a class="link" href="https://github.com/ziutek92-jpg/grok-companion" target="_blank" rel="noopener">Kod źródłowy na GitHubie</a></section>`;
}
function mountSettings() {
  $('#nm').oninput = (e) => settings.set({ name: e.target.value });
  $('#imp').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { importAll(await f.text()); applyAccent(); toast('Zaimportowano'); route(); } catch (err) { toast(err.message); }
  };
}

/* ---------- tile editor ---------- */
const ICON_CHOICES = ['zap', 'message-circle', 'image', 'globe', 'cpu', 'compass', 'camera', 'file-text', 'bookmark', 'star'];
function tileSheet() {
  let list = tiles.get().map((t) => ({ ...t }));
  const draw = (sh) => {
    $('#tl', sh).innerHTML = list.map((t, i) => `
      <div class="trow glass"><span class="t-ic sm">${icon(t.icon, 18)}</span>
        <div class="tf"><input data-i="${i}" data-f="label" value="${esc(t.label)}" placeholder="Nazwa" /><input data-i="${i}" data-f="url" value="${esc(t.url)}" placeholder="https://… lub link aplikacji" inputmode="url" /></div>
        <button class="star" data-del="${i}" aria-label="Usuń">${icon('trash-2', 18)}</button></div>`).join('');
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
      tiles.set(list); close(); toast('Zapisano skróty'); route();
    };
  });
}

/* ---------- actions (delegacja zdarzeń) ---------- */
const findP = (id) => prompts.get().find((p) => p.id === id);
const findI = (id) => inbox.find((i) => i.id === id);
const ACT = {
  async tile(el) {
    const t = tiles.get().find((x) => x.id === el.dataset.id);
    if (!t) return;
    if (!t.url) { tileSheet(); toast('Wpisz link do swojego Grok Bota'); return; }
    buzz(); window.open(t.url, '_blank', 'noopener');
  },
  'edit-tiles': () => tileSheet(),
  dictate() { location.hash = '#/compose?mic=1'; },
  async 'paste-ask'() {
    try { const t = await navigator.clipboard.readText(); if (!t.trim()) return toast('Schowek jest pusty'); askGrok(t); }
    catch { toast('Brak dostępu do schowka – wklej w kompozytorze'); location.hash = '#/compose'; }
  },
  install: async () => { if (installEvent) { installEvent.prompt(); await installEvent.userChoice; installEvent = null; updateInstallSlot(); } },
  'p-new': () => promptSheet(),
  'p-edit': (el) => promptSheet(findP(el.dataset.id)),
  'p-del'(el) {
    if (!confirm('Usunąć ten prompt?')) return;
    prompts.set(prompts.get().filter((p) => p.id !== el.dataset.id)); route();
  },
  'p-fav'(el) { const a = prompts.get(); const p = a.find((x) => x.id === el.dataset.id); p.fav = !p.fav; prompts.set(a); buzz(); route(); },
  async 'p-copy'(el) { const p = findP(el.dataset.id); toast((await copy(p.text)) ? 'Skopiowano prompt' : 'Nie udało się skopiować'); },
  'p-use'(el) {
    const a = prompts.get(); const p = a.find((x) => x.id === el.dataset.id); p.uses = (p.uses || 0) + 1; prompts.set(a);
    const t = p.text.trim();
    if (/[:\n]$/.test(p.text.trimEnd()) || /\n\s*$/.test(p.text)) { draft.set(p.text); location.hash = '#/compose'; toast('Dopisz treść i wyślij do Grok'); }
    else askGrok(t);
  },
  'p-edit-in'(el) { draft.set(findP(el.dataset.id).text); location.hash = '#/compose'; },
  cat(el) { pFilter.cat = el.dataset.cat; route(); },
  'fav-filter'() { pFilter.favOnly = !pFilter.favOnly; route(); },
  mic() {
    const ta = $('#ct');
    if (rec) { stopDictation(); micState(false); } else startDictation(ta, micState);
  },
  'c-ask': () => askGrok($('#ct').value),
  async 'c-copy'() { const v = $('#ct').value; if (!v.trim()) return toast('Nic do skopiowania'); toast((await copy(v)) ? 'Skopiowano' : 'Nie udało się skopiować'); },
  'c-clear'() { $('#ct').value = ''; $('#ct').dispatchEvent(new Event('input')); },
  'c-ins'(el) { const ta = $('#ct'); ta.value = findP(el.dataset.id).text + (ta.value ? '\n' + ta.value : ''); ta.dispatchEvent(new Event('input')); ta.focus(); },
  'c-save'() {
    const v = $('#ct').value; if (!v.trim()) return toast('Najpierw coś napisz');
    promptSheet({ id: uid(), title: v.trim().split('\n')[0].slice(0, 40), cat: '', text: v, fav: false, uses: 0, _new: true });
  },
  async 'c-inbox'() {
    const v = $('#ct').value; if (!v.trim()) return toast('Najpierw coś napisz');
    await addInbox({ kind: 'text', text: v }); toast('Zapisano w skrzynce'); inbox = await listInbox(); renderTabs('compose');
  },
  async 'i-paste'() {
    try { const t = await navigator.clipboard.readText(); if (!t.trim()) return toast('Schowek jest pusty');
      const m = t.trim().match(/^https?:\/\/\S+$/);
      await addInbox({ kind: m ? 'link' : 'clip', text: m ? '' : t, url: m ? t.trim() : '' }); toast('Dodano ze schowka'); route(); }
    catch { toast('Brak dostępu do schowka – przytrzymaj pole i wklej w notatce'); ACT['i-note'](); }
  },
  'i-note'() {
    openSheet(`<h2>Nowa notatka</h2><label>Treść<textarea id="nt" rows="7" placeholder="Wklej lub wpisz…"></textarea></label>
      <div class="row end"><button class="chip" data-close>Anuluj</button><button class="chip primary" id="nsave">${icon('save', 14)} Zapisz</button></div>`,
    (sh, close) => { $('#nsave', sh).onclick = async () => { const v = $('#nt', sh).value.trim(); if (!v) return; await addInbox({ kind: 'text', text: v }); close(); route(); }; });
  },
  'i-ask': (el) => askGrok(itemText(findI(el.dataset.id))),
  'i-use'(el) { draft.set(itemText(findI(el.dataset.id))); location.hash = '#/compose'; },
  async 'i-copy'(el) { toast((await copy(itemText(findI(el.dataset.id)))) ? 'Skopiowano' : 'Nie udało się skopiować'); },
  async 'i-del'(el) { await delInbox(el.dataset.id); route(); },
  async 'i-clear'() { if (confirm('Wyczyścić całą skrzynkę?')) { await clearInbox(); route(); } },
  async 'i-share'(el) {
    const it = findI(el.dataset.id);
    try { const f = new File([it.blob], it.title || 'obraz', { type: it.mime }); await navigator.share({ files: [f] }); } catch { toast('Udostępnianie niedostępne'); }
  },
  'i-open-grok': () => window.open(TARGETS[settings.get().target].home, '_blank', 'noopener'),
  accent(el) { settings.set({ accent: el.dataset.k }); applyAccent(); route(); },
  target(el) { settings.set({ target: el.dataset.k }); route(); },
  haptics() { settings.set({ haptics: !settings.get().haptics }); route(); },
  async export() {
    const blob = new Blob([exportAll(await listInbox())], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'grok-companion-kopia.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  import: () => $('#imp').click(),
  async reset() { if (confirm('Usunąć wszystkie dane aplikacji z tego telefonu?')) { resetAll(); await clearInbox(); applyAccent(); route(); toast('Zresetowano'); } }
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (fn) { buzz(8); fn(el); }
});

/* ---------- start ---------- */
// Awaryjne przyjęcie udostępnienia przez GET (?title=&text=&url=) – np. zakładka/skrót.
async function handleQueryShare() {
  const p = new URLSearchParams(location.search);
  const text = p.get('text') || '', url = p.get('url') || '', title = p.get('title') || '';
  if (!(text || url || title)) return false;
  await addInbox({ kind: url || /https?:\/\/\S+/.test(text) ? 'link' : 'text', title, text, url: url || (text.match(/https?:\/\/\S+/) || [''])[0] });
  history.replaceState(null, '', location.pathname + '#/inbox?shared=1');
  return true;
}
applyAccent();
handleQueryShare().finally(route);
