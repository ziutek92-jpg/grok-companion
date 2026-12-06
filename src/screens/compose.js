import { $, esc, icon, ACT, toast, SR, startDictation, stopDictation, isDictating, askGrok, sendToChat, copy, state, currentTarget, TARGETS } from '../core.js';
import { bot, sendToBot, BOT_OK } from '../bot.js';
import { pin } from '../providers.js';
import { prompts, draft, settings } from '../store.js';
import { addInbox, listInbox, uid } from '../idb.js';

function render() {
  const favs = prompts.get().filter((p) => p.fav).slice(0, 6);
  const web = TARGETS[settings.get().target === 'x' ? 'x' : 'grok'];
  return `
  <header class="top"><div><p class="eyebrow">Kompozytor</p><h1>Dyktuj i twórz</h1></div>
    <a class="round" href="#/home" aria-label="Wróć do skrótów">${icon('x', 20)}</a></header>
  <section class="composer glass">
    <textarea id="ct" rows="9" placeholder="Napisz lub podyktuj tekst…" aria-label="Treść">${esc(draft.get())}</textarea>
    <div class="c-foot"><span id="cc" class="count">0 znaków</span>
      <button class="chip ghost" data-act="c-clear">${icon('x', 14)} Wyczyść</button></div>
  </section>
  <div class="mic-wrap">
    <button id="mic" class="mic ${SR ? '' : 'off'}" data-act="mic" aria-label="Dyktuj"><span class="ring"></span><span class="ring r2"></span>${icon('mic', 34)}</button>
    <p id="mic-h" class="hint">${SR ? 'Dotknij i mów po polsku' : 'Dyktowanie niedostępne w tej przeglądarce (użyj Chrome / Safari)'}</p>
  </div>
  ${favs.length ? `<div class="chips tight">${favs.map((p) => `<button class="chip" data-act="c-ins" data-id="${p.id}">+ ${esc(p.title)}</button>`).join('')}</div>` : ''}
  <div class="dock">
    <button class="chip big primary" data-act="c-chat">${icon('message-square', 18)} Wyślij do czatu</button>
    <button class="chip big" data-act="c-web">${icon('external-link', 18)} ${esc(web.short)}</button>
    <button class="chip big" data-act="c-bot">${icon('cpu', 18)} Grok Bot</button>
    <button class="chip big" data-act="c-copy">${icon('copy', 18)} Kopiuj</button>
    <button class="chip big" data-act="c-save">${icon('bookmark', 18)} Prompt</button>
  </div>
  <div class="row center"><button class="chip ghost" data-act="c-inbox">${icon('inbox', 14)} Zapisz w skrzynce</button></div>`;
}
function micState(on) {
  const m = $('#mic'); if (!m) return;
  m.classList.toggle('live', on);
  $('#mic-h').textContent = on ? 'Słucham… dotknij, aby zakończyć' : 'Dotknij i mów po polsku';
}
function mount(q) {
  const ta = $('#ct'), cc = $('#cc');
  const upd = () => { cc.textContent = ta.value.length + ' znaków'; draft.set(ta.value); };
  ta.oninput = upd; upd();
  if (q.get('mic') === '1' && SR) setTimeout(() => $('#mic')?.click(), 350);
}
const val = () => $('#ct').value;
export default {
  render, mount,
  actions: {
    mic() { if (isDictating()) { stopDictation(); micState(false); } else startDictation($('#ct'), micState); },
    'c-chat'() { if (!val().trim()) return toast('Najpierw coś napisz'); sendToChat(val(), true); },
    'c-web': () => askGrok(val(), true),
    async 'c-bot'() {
      if (!val().trim()) return toast('Najpierw coś napisz');
      if (!bot.ready()) { toast('Najpierw wklej sekret mostu w Ustawieniach → Grok Bot'); location.hash = '#/settings'; return; }
      if (pin.enabled() && !pin.isUnlocked()) { const { askPin } = await import('./settings.js'); if (!(await askPin('unlock'))) return; }
      try { const r = await sendToBot({ text: val().trim(), title: 'Z kompozytora' }); toast(r.queued ? 'Zapisano w kolejce (brak sieci). Odpowiedź pojawi się w czacie Grok Bota.' : BOT_OK); }
      catch (e) { toast(e.message); }
    },
    async 'c-copy'() { if (!val().trim()) return toast('Nic do skopiowania'); toast((await copy(val())) ? 'Skopiowano' : 'Nie udało się skopiować'); },
    'c-clear'() { $('#ct').value = ''; $('#ct').dispatchEvent(new Event('input')); },
    'c-ins'(el) { const ta = $('#ct'); ta.value = prompts.get().find((p) => p.id === el.dataset.id).text + (ta.value ? '\n' + ta.value : ''); ta.dispatchEvent(new Event('input')); ta.focus(); },
    async 'c-save'() {
      const v = val(); if (!v.trim()) return toast('Najpierw coś napisz');
      const { promptSheet } = await import('./prompts.js');
      promptSheet({ id: uid(), title: v.trim().split('\n')[0].slice(0, 40), cat: '', text: v, fav: false, uses: 0, _new: true });
    },
    async 'c-inbox'() {
      const v = val(); if (!v.trim()) return toast('Najpierw coś napisz');
      await addInbox({ kind: 'text', text: v }); state.inbox = await listInbox(); toast('Zapisano w skrzynce');
    }
  }
};
