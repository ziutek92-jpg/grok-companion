import { $, esc, icon, ACT, toast, state, ago, openSheet, askGrok, sendToChat, copy } from '../core.js';
import { draft } from '../store.js';
import { bot, sendToBot, BOT_OK } from '../bot.js';
import { pin } from '../providers.js';
import { addInbox, delInbox, clearInbox } from '../idb.js';

const rerender = () => ACT.__route();
const findI = (id) => state.inbox.find((i) => i.id === id);
const itemText = (it) => [it.title, it.text, it.url && !(it.text || '').includes(it.url) ? it.url : ''].filter(Boolean).join('\n').trim();

function render(q) {
  const items = state.inbox.map((it) => {
    let body = '';
    if (it.kind === 'image' && it.blob) { const u = URL.createObjectURL(it.blob); state.objectUrls.push(u); body = `<img class="thumb" src="${u}" alt="Udostępniony obraz" loading="lazy" decoding="async" />`; }
    else body = `<p class="item-t">${esc((it.text || it.url || '').trim().slice(0, 400))}</p>`;
    const ic = it.kind === 'image' ? 'image' : it.kind === 'link' ? 'link' : it.kind === 'clip' ? 'clipboard' : 'file-text';
    const label = { image: 'Obraz', link: 'Link', clip: 'Schowek', text: 'Tekst' }[it.kind] || 'Tekst';
    return `<article class="item glass">
      <div class="item-h"><div class="kind">${icon(ic, 16)}<span>${label} · ${ago(it.ts)}</span></div>
      <button class="star" data-act="i-del" data-id="${it.id}" aria-label="Usuń">${icon('trash-2', 18)}</button></div>
      ${it.title ? `<h3>${esc(it.title)}</h3>` : ''}${body}
      <div class="row">
        ${it.kind !== 'image' ? `<button class="chip primary" data-act="i-ask" data-id="${it.id}">${icon('message-square', 14)} Do czatu</button>
        <button class="chip" data-act="i-bot" data-id="${it.id}">${icon('cpu', 14)} Grok Bot</button>
        <button class="chip" data-act="i-web" data-id="${it.id}">${icon('external-link', 14)} Grok web</button>
        <button class="chip ghost" data-act="i-use" data-id="${it.id}" aria-label="Do kompozytora">${icon('edit-3', 14)}</button>
        <button class="chip ghost" data-act="i-copy" data-id="${it.id}" aria-label="Kopiuj">${icon('copy', 14)}</button>` :
        `<button class="chip primary" data-act="i-img-chat" data-id="${it.id}">${icon('message-square', 14)} Zapytaj o obraz</button>
         <button class="chip" data-act="i-share" data-id="${it.id}">${icon('share-2', 14)} Udostępnij</button>`}
      </div></article>`;
  }).join('');
  return `
  <header class="top"><div><p class="eyebrow">Udostępnione i wklejone</p><h1>Skrzynka</h1></div>
    ${state.inbox.length ? `<button class="round" data-act="i-clear" aria-label="Wyczyść skrzynkę">${icon('trash-2', 20)}</button>` : ''}</header>
  <div class="row spread"><button class="chip big" data-act="i-paste">${icon('clipboard', 18)} Wklej ze schowka</button>
    <button class="chip big" data-act="i-note">${icon('plus', 18)} Nowa notatka</button></div>
  ${q.get('shared') ? `<div class="banner glass">${icon('check', 18)} Dodano udostępnioną treść</div>` : ''}
  <section class="list">${items || `<div class="empty glass"><span>${icon('inbox', 34)}</span>
    <h3>Pusto</h3><p>Na Androidzie (Chrome, po zainstalowaniu aplikacji) wybierz w dowolnej aplikacji <b>Udostępnij → Grok Companion</b> – tekst, link lub obraz trafi tutaj.</p>
    <p class="muted">iOS nie obsługuje udostępniania do aplikacji webowych – użyj „Wklej ze schowka”.</p></div>`}</section>`;
}
function mount(q) { if (q.get('shared')) history.replaceState(null, '', location.pathname + '#/inbox'); }

async function blobToDataUrl(blob) {
  const { shrinkImage } = await import('../image.js');
  return shrinkImage(blob);
}
export default {
  render, mount,
  actions: {
    async 'i-paste'() {
      try { const t = await navigator.clipboard.readText(); if (!t.trim()) return toast('Schowek jest pusty');
        const m = t.trim().match(/^https?:\/\/\S+$/);
        await addInbox({ kind: m ? 'link' : 'clip', text: m ? '' : t, url: m ? t.trim() : '' }); toast('Dodano ze schowka'); rerender(); }
      catch { toast('Brak dostępu do schowka – wklej w notatce'); ACT['i-note'](); }
    },
    'i-note'() {
      openSheet(`<h2>Nowa notatka</h2><label>Treść<textarea id="nt" rows="7" placeholder="Wklej lub wpisz…"></textarea></label>
        <div class="row end"><button class="chip" data-close>Anuluj</button><button class="chip primary" id="nsave">${icon('save', 14)} Zapisz</button></div>`,
      (sh, close) => { $('#nsave', sh).onclick = async () => { const v = $('#nt', sh).value.trim(); if (!v) return; await addInbox({ kind: 'text', text: v }); close(); rerender(); }; });
    },
    'i-ask': (el) => sendToChat(itemText(findI(el.dataset.id)), false),
    'i-web': (el) => askGrok(itemText(findI(el.dataset.id)), true),
    async 'i-bot'(el) {
      if (!bot.ready()) { toast('Najpierw wklej sekret mostu w Ustawieniach → Grok Bot'); location.hash = '#/settings'; return; }
      if (pin.enabled() && !pin.isUnlocked()) { const { askPin } = await import('./settings.js'); if (!(await askPin('unlock'))) return; }
      try { const r = await sendToBot({ text: itemText(findI(el.dataset.id)), title: findI(el.dataset.id).title || 'Ze skrzynki', links: [findI(el.dataset.id).url].filter(Boolean) }); toast(r.queued ? 'Zapisano w kolejce (brak sieci). Odpowiedź pojawi się w czacie Grok Bota.' : BOT_OK); }
      catch (e) { toast(e.message); }
    },
    'i-use'(el) { draft.set(itemText(findI(el.dataset.id))); location.hash = '#/compose'; },
    async 'i-copy'(el) { toast((await copy(itemText(findI(el.dataset.id)))) ? 'Skopiowano' : 'Nie udało się skopiować'); },
    async 'i-del'(el) { await delInbox(el.dataset.id); rerender(); },
    async 'i-clear'() { if (confirm('Wyczyścić całą skrzynkę?')) { await clearInbox(); rerender(); } },
    async 'i-img-chat'(el) {
      const it = findI(el.dataset.id);
      const url = await blobToDataUrl(it.blob);
      sessionStorage.setItem('gc.chat.pending', JSON.stringify({ text: 'Co jest na tym obrazie?', images: [url], autoSend: false }));
      location.hash = '#/';
    },
    async 'i-share'(el) {
      const it = findI(el.dataset.id);
      try { const f = new File([it.blob], it.title || 'obraz', { type: it.mime }); await navigator.share({ files: [f] }); } catch { toast('Udostępnianie niedostępne'); }
    }
  }
};
