import { $, esc, icon, ACT, toast, buzz, openSheet, copy } from '../core.js';
import { prompts, draft } from '../store.js';
import { uid } from '../idb.js';

const rerender = () => ACT.__route();
let pFilter = { q: '', cat: 'Wszystkie', favOnly: false };
const findP = (id) => prompts.get().find((p) => p.id === id);

function render() {
  const all = prompts.get();
  const cats = ['Wszystkie', ...new Set(all.map((p) => p.cat).filter(Boolean))];
  return `
  <header class="top"><div><p class="eyebrow">Biblioteka</p><h1>Prompty</h1></div>
    <button class="round primary" data-act="p-new" aria-label="Nowy prompt">${icon('plus', 22)}</button></header>
  <div class="search glass">${icon('search', 18)}<input id="ps" type="search" placeholder="Szukaj promptów…" value="${esc(pFilter.q)}" aria-label="Szukaj promptów" />
    <button class="star-f ${pFilter.favOnly ? 'on' : ''}" data-act="fav-filter" aria-label="Tylko ulubione">${icon('star', 18)}</button></div>
  <div class="chips">${cats.map((c) => `<button class="chip ${c === pFilter.cat ? 'primary' : ''}" data-act="cat" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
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
        <button class="chip primary" data-act="p-use" data-id="${p.id}">${icon('send', 14)} Użyj</button>
        <button class="chip" data-act="p-edit-in" data-id="${p.id}">${icon('edit-3', 14)} W kompozytorze</button>
        <button class="chip ghost" data-act="p-copy" data-id="${p.id}" aria-label="Kopiuj prompt">${icon('copy', 14)}</button>
        <button class="chip ghost" data-act="p-edit" data-id="${p.id}" aria-label="Zmień prompt">${icon('edit-2', 14)}</button>
        <button class="chip ghost" data-act="p-del" data-id="${p.id}" aria-label="Usuń prompt">${icon('trash-2', 14)}</button>
      </div>
    </article>`).join('');
}
function mount() { $('#ps').oninput = (e) => { pFilter.q = e.target.value; $('#plist').innerHTML = promptList(); }; }

export function promptSheet(p) {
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
      const all = prompts.get(); const { _new, ...rest } = p; const next = { ...rest, title, cat: $('#pc', sh).value.trim() || 'Inne', text };
      const i = all.findIndex((x) => x.id === p.id);
      i >= 0 ? (all[i] = next) : all.unshift(next);
      prompts.set(all); close(); toast('Zapisano prompt'); if (location.hash.startsWith('#/prompts')) rerender();
    };
  });
}

export default {
  render, mount,
  actions: {
    'p-new': () => promptSheet(),
    'p-edit': (el) => promptSheet(findP(el.dataset.id)),
    'p-del'(el) { if (!confirm('Usunąć ten prompt?')) return; prompts.set(prompts.get().filter((p) => p.id !== el.dataset.id)); rerender(); },
    'p-fav'(el) { const a = prompts.get(); const p = a.find((x) => x.id === el.dataset.id); p.fav = !p.fav; prompts.set(a); buzz(); rerender(); },
    async 'p-copy'(el) { toast((await copy(findP(el.dataset.id).text)) ? 'Skopiowano prompt' : 'Nie udało się skopiować'); },
    'p-edit-in'(el) { draft.set(findP(el.dataset.id).text); location.hash = '#/compose'; },
    cat(el) { pFilter.cat = el.dataset.cat; rerender(); },
    'fav-filter'() { pFilter.favOnly = !pFilter.favOnly; rerender(); }
  }
};
