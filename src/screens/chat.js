// Czat w aplikacji: rozmowa z modelami (domyślnie Grok przez API xAI) ze strumieniowaniem odpowiedzi.
import { $, esc, icon, ACT, toast, buzz, openSheet, copy, ago, SR, startDictation, stopDictation, isDictating } from '../core.js';
import { settings, prompts } from '../store.js';
import { bot, sendToBot, BOT_OK, pending } from '../bot.js';
import { askNotifyOnce, notifyReply } from '../notify.js';
import { pin } from '../providers.js';
import { uid, saveChat, getChat, listChats, delChat } from '../idb.js';
import { providers, getKey } from '../providers.js';
import { streamChat } from '../llm.js';

const CUR = 'gc.chat.current';
let chat = null;
let abort = null;
let attachments = [];
let md = null;
const mdReady = () => (md ? Promise.resolve(md) : import('../markdown.js').then((m) => (md = m.md)));

const newChat = () => ({ id: uid(), title: 'Nowy czat', ts: Date.now(), system: null, providerId: null, model: null, messages: [] });
const persist = () => (chat.messages.length ? saveChat(chat) : Promise.resolve());
const isStreaming = () => !!abort;
function provider() { return (chat?.providerId && providers.get(chat.providerId)) || providers.active(); }
const modelName = () => chat?.model || provider()?.model || '';

async function ensureChat(q) {
  if (q.get('new') === '1') { if (!isStreaming()) chat = newChat(); history.replaceState(null, '', location.pathname + '#/'); }
  if (chat && (isStreaming() || chat.id === localStorage.getItem(CUR) || !chat.messages.length)) return;
  const id = localStorage.getItem(CUR);
  chat = (id && (await getChat(id).catch(() => null))) || newChat();
  for (const m of chat.messages) if (m.streaming) { m.streaming = false; m.stopped = true; }
}

/* ---------- widok ---------- */
const mdHtml = (t) => (md ? md(t) : `<p class="pre">${esc(t)}</p>`);
function aiInner(m, i, last) {
  const think = m.reasoning ? `<details class="think"${m.streaming && !m.content ? ' open' : ''}><summary>${icon('cpu', 14)} Proces myślenia</summary><div class="think-t">${esc(m.reasoning)}</div></details>` : '';
  const body = m.content ? `<div class="md">${mdHtml(m.content)}</div>` : m.streaming ? `<div class="typing"><i></i><i></i><i></i></div>` : '';
  const err = m.error ? `<div class="err">${icon('alert-triangle', 16)}<span>${esc(m.error)}</span></div>` : '';
  const stop = m.stopped ? `<p class="muted small">Zatrzymano</p>` : '';
  const acts = m.streaming ? '' : `<div class="m-act">
      ${m.content ? `<button data-act="m-copy" data-i="${i}" aria-label="Kopiuj odpowiedź">${icon('copy', 15)}</button>` : ''}
      ${m.content && !m.fromBot ? `<button data-act="m-bot" data-i="${i}" aria-label="Wyślij do Grok Bota">${icon('cpu', 15)}</button>` : ''}
      ${last && !m.fromBot ? `<button data-act="m-regen" aria-label="Wygeneruj ponownie">${icon('refresh-cw', 15)}</button>` : ''}
      <span class="m-model">${esc(m.model || '')}</span></div>`;
  return think + body + err + stop + acts;
}
function msgHtml(m, i, last) {
  if (m.role === 'user') {
    const imgs = (m.images || []).map((u) => `<img src="${u}" alt="Załączony obraz" class="m-img" loading="lazy" decoding="async" />`).join('');
    return `<div class="msg user"><div class="bubble">${imgs}${m.content ? `<p class="pre">${esc(m.content)}</p>` : ''}</div>
      <div class="m-act r"><button data-act="m-copy" data-i="${i}" aria-label="Kopiuj wiadomość">${icon('copy', 14)}</button><button data-act="m-bot" data-i="${i}" aria-label="Wyślij do Grok Bota">${icon('cpu', 14)}</button><button data-act="m-edit" data-i="${i}" aria-label="Edytuj i wyślij ponownie">${icon('edit-2', 14)}</button></div></div>`;
  }
  if (m.role === 'bridge') {
    if (m.done) return '';
    if (m.botId && pending.has(m.botId)) return `<div class="msg bridge"><div class="bridge-note wait" role="status"><div class="typing"><i></i><i></i><i></i></div><span>czekam na odpowiedź bota…</span></div></div>`;
    if (m.botId && !m.queuedMsg) return `<div class="msg bridge"><div class="bridge-note">${icon('clock', 16)}<span>Bot jeszcze nie odpowiedział. Gdy to zrobi, odpowiedź pojawi się tutaj.</span></div></div>`;
    return `<div class="msg bridge"><div class="bridge-note">${icon('cpu', 16)}<span>${esc(m.content)}</span></div></div>`;
  }
  return `<div class="msg ai" data-i="${i}"><div class="ai-av">${icon('zap', 16)}</div><div class="ai-body">${aiInner(m, i, last)}</div></div>`;
}
function emptyHtml() {
  const p = provider();
  if (!p) return `<section class="onboard glass">
      <div class="ob-ic">${icon('message-square', 30)}</div>
      <h2>Czat z Grokiem w aplikacji</h2>
      <p>Pisz tutaj i dostawaj odpowiedzi od razu – bez otwierania Groka. Wystarczy Twój prywatny klucz API xAI.</p>
      <ol class="steps"><li>Wejdź na <a class="link" href="https://console.x.ai" target="_blank" rel="noopener">console.x.ai</a> i utwórz klucz API.</li><li>Wklej go tutaj – zostaje tylko na tym telefonie.</li><li>Pisz albo dyktuj 🎙️</li></ol>
      <button class="chip big primary" data-act="chat-setup">${icon('key', 18)} Połącz klucz API</button>
      <p class="muted">To rozmowa z <b>modelami Grok przez API xAI</b> (płatne wg zużycia u xAI), a nie z asystentem Grok Bot. Możesz też dodać OpenAI, OpenRouter, Groq, Mistral lub własny adres.</p>
    </section>`;
  const favs = prompts.get().filter((x) => x.fav).slice(0, 4);
  const sugg = ['Wyjaśnij mi prosto, jak działa inflacja', 'Zaplanuj mi zdrowy jadłospis na 3 dni', 'Napisz krótkiego maila z przeprosinami za spóźnienie'];
  return `<section class="hello">
      <div class="ob-ic">${icon('zap', 30)}</div>
      <h2>O co chcesz zapytać?</h2>
      <p class="muted">${esc(p.name)} · ${esc(modelName())}</p>
      <div class="sugg">${favs.map((f) => `<button class="chip" data-act="chat-prompt" data-id="${f.id}">${icon('bookmark', 14)} ${esc(f.title)}</button>`).join('')}
        ${sugg.map((s) => `<button class="chip ghost-t" data-act="chat-sugg">${esc(s)}</button>`).join('')}</div>
    </section>`;
}
function messagesHtml() {
  if (!chat.messages.length) return emptyHtml();
  const lastAi = chat.messages.length - 1;
  return chat.messages.map((m, i) => msgHtml(m, i, i === lastAi && m.role === 'assistant')).join('');
}
function attHtml() {
  return attachments.map((u, i) => `<div class="att-i"><img src="${u}" alt="Załącznik" /><button data-act="att-del" data-i="${i}" aria-label="Usuń załącznik">${icon('x', 12)}</button></div>`).join('');
}
async function render(q) {
  await ensureChat(q);
  if (chat.messages.length) await mdReady(); // Markdown dociągany dopiero, gdy jest co renderować
  const p = provider();
  return `
  <header class="chat-top glass">
    <button class="round" data-act="chat-list" aria-label="Historia rozmów">${icon('list', 20)}</button>
    <button class="model-pill" data-act="chat-model" title="Model i instrukcja">
      <b>${esc(chat.title)}</b><small><span class="dot ${p ? 'ok' : ''}"></span>${p ? esc(p.name.split(' ')[0] + ' · ' + modelName()) : 'nie połączono'} ${icon('chevron-down', 12)}</small></button>
    <button class="round primary" data-act="chat-new" aria-label="Nowy czat">${icon('plus', 20)}</button>
  </header>
  <div id="msgs" class="msgs" aria-live="polite">${messagesHtml()}</div>
  <form id="cbar" class="cbar glass" autocomplete="off">
    <div id="att" class="att">${attHtml()}</div>
    <div class="dest-seg" role="group" aria-label="Dokąd wysłać">
      <button type="button" class="${settings.get().dest !== 'bot' ? 'on' : ''}" data-act="dest" data-k="api">Czat API</button>
      <button type="button" class="${settings.get().dest === 'bot' ? 'on' : ''}" data-act="dest" data-k="bot">Grok Bot</button>
    </div>
    <div class="cb-row">
      <button type="button" class="cb-b" data-act="chat-prompts" aria-label="Wstaw zapisany prompt">${icon('bookmark', 20)}</button>
      <button type="button" class="cb-b ${p?.vision ? '' : 'hide'}" data-act="chat-attach" aria-label="Dołącz zdjęcie">${icon('paperclip', 20)}</button>
      <textarea id="cin" rows="1" placeholder="${settings.get().dest === 'bot' ? 'Napisz do Grok Bota…' : 'Napisz do Groka…'}" aria-label="Wiadomość" enterkeyhint="${settings.get().enter ? 'send' : 'enter'}"></textarea>
      <button type="button" class="cb-b ${SR ? '' : 'hide'}" id="cmic" data-act="chat-mic" aria-label="Dyktuj">${icon('mic', 20)}</button>
      <button type="submit" class="cb-send" id="csend" aria-label="Wyślij">${icon('send', 18)}</button>
    </div>
    <input type="file" id="cfile" accept="image/*" multiple hidden />
  </form>`;
}

/* ---------- aktualizacja na żywo ---------- */
const nearBottom = () => innerHeight + scrollY >= document.documentElement.scrollHeight - 160;
const toBottom = (smooth) => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
function drawMessages(stick = true) {
  const box = $('#msgs'); if (!box) return;
  box.innerHTML = messagesHtml();
  decorateCode(box);
  if (stick) toBottom();
}
function decorateCode(root) {
  root.querySelectorAll('.md pre').forEach((pre) => {
    if (pre.querySelector('.code-copy')) return;
    const b = document.createElement('button'); b.className = 'code-copy'; b.dataset.act = 'code-copy'; b.type = 'button'; b.setAttribute('aria-label', 'Kopiuj kod'); b.innerHTML = icon('copy', 14);
    pre.appendChild(b);
  });
}
function setStreamingUi(on) {
  const s = $('#csend'); if (!s) return;
  s.classList.toggle('stop', on);
  s.innerHTML = on ? icon('square', 16) : icon('send', 18);
  s.setAttribute('aria-label', on ? 'Zatrzymaj' : 'Wyślij');
}
function paintLive(m) {
  if (!m.streaming) return; // końcowy widok rysuje drawMessages()
  const i = chat.messages.indexOf(m);
  const el = document.querySelector(`.msg.ai[data-i="${i}"] .ai-body`); if (!el) return;
  const stick = nearBottom();
  el.innerHTML = aiInner(m, i, false);
  if (stick) toBottom();
}

/* ---------- wysyłanie ---------- */
async function resolveKey(p) {
  try { return await getKey(p); }
  catch (e) {
    if (e.message !== 'LOCKED') throw e;
    const { askPin } = await import('./settings.js');
    if (!(await askPin('unlock'))) return null;
    return getKey(p);
  }
}
function apiMessages(p) {
  const sys = (chat.system ?? settings.get().system ?? '').trim();
  const out = sys ? [{ role: 'system', content: sys }] : [];
  for (const m of chat.messages) {
    if (m.streaming) continue;
    if (m.role === 'bridge') continue;
    if (m.role === 'assistant') { if (m.content) out.push({ role: 'assistant', content: m.content }); continue; }
    if (m.images?.length && p.vision) out.push({ role: 'user', content: [...m.images.map((url) => ({ type: 'image_url', image_url: { url, detail: 'high' } })), ...(m.content ? [{ type: 'text', text: m.content }] : [])] });
    else out.push({ role: 'user', content: m.content || '(obraz – ten model nie obsługuje obrazów)' });
  }
  return out;
}
async function send(text, images = []) {
  if (isStreaming()) return;
  const p = provider();
  if (!p) return openSetup();
  const key = await resolveKey(p); if (key === null) return;
  chat.messages.push({ role: 'user', content: text, images, ts: Date.now() });
  if (chat.title === 'Nowy czat') chat.title = (text || 'Pytanie o obraz').replace(/\s+/g, ' ').slice(0, 48);
  localStorage.setItem(CUR, chat.id);
  await respond(p, key);
}
async function respond(p, key) {
  const m = { role: 'assistant', content: '', reasoning: '', model: chat.model || p.model, ts: Date.now(), streaming: true };
  const messages = apiMessages(p);
  chat.messages.push(m); chat.ts = Date.now();
  abort = new AbortController();
  drawMessages(); setStreamingUi(true); buzz(10);
  const top = $('.model-pill b'); if (top) top.textContent = chat.title;
  let queued = false;
  const paint = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; paintLive(m); }); };
  try {
    if (m.content === '') mdReady();
    for await (const c of streamChat({ baseUrl: p.baseUrl, key, model: m.model, messages, signal: abort.signal })) {
      if (c.content) m.content += c.content;
      if (c.reasoning) m.reasoning += c.reasoning;
      if (c.usage) m.usage = c.usage;
      paint();
    }
  } catch (e) {
    if (e.name === 'AbortError') m.stopped = true; else m.error = e.message;
  }
  m.streaming = false; abort = null;
  await persist();
  if (document.body.dataset.screen === 'chat') { await mdReady(); drawMessages(nearBottom()); setStreamingUi(false); }
  if (!m.error) buzz(15);
}
async function regenerate() {
  const p = provider(); if (!p || isStreaming()) return;
  while (chat.messages.length && chat.messages.at(-1).role === 'assistant') chat.messages.pop();
  if (!chat.messages.length) return;
  const key = await resolveKey(p); if (key === null) return;
  await respond(p, key);
}
async function openSetup() {
  const { providerSheet } = await import('./settings.js');
  providerSheet(null, () => ACT.__route());
}

/* ---------- montaż ---------- */
function autosize(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 168) + 'px'; }
function consumePending() {
  const raw = sessionStorage.getItem('gc.chat.pending'); if (!raw) return;
  sessionStorage.removeItem('gc.chat.pending');
  const { text = '', images = [], autoSend } = JSON.parse(raw);
  const ta = $('#cin'); if (!ta) return;
  if (images.length) { attachments.push(...images); $('#att').innerHTML = attHtml(); }
  if (autoSend && text.trim()) { if (chat.messages.length && !isStreaming()) chat = newChat(); send(text.trim(), attachments.splice(0)); $('#att').innerHTML = ''; return; }
  ta.value = text; autosize(ta); ta.focus();
}
function micUi(on) { $('#cmic')?.classList.toggle('live', on); }
function mount() {
  const ta = $('#cin'), form = $('#cbar');
  decorateCode($('#msgs'));
  requestAnimationFrame(() => toBottom());
  if (isStreaming()) setStreamingUi(true);
  ta.addEventListener('input', () => autosize(ta));
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && (settings.get().enter || e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); }
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    if (isStreaming()) { abort.abort(); return; }
    stopDictation(); micUi(false);
    const text = ta.value.trim(); if (!text && !attachments.length) return;
    const imgs = attachments.splice(0); $('#att').innerHTML = '';
    ta.value = ''; autosize(ta);
    if (settings.get().dest === 'bot') dispatchBot(text, imgs);
    else send(text, imgs);
  };
  $('#cfile').onchange = async (e) => {
    const { shrinkImage } = await import('../image.js');
    for (const f of e.target.files) attachments.push(await shrinkImage(f));
    e.target.value = ''; $('#att').innerHTML = attHtml();
  };
  window.addEventListener('gc:pending', consumePending);
  consumePending();
}
function unmount() { window.removeEventListener('gc:pending', consumePending); }

/* ---------- arkusze ---------- */
async function historySheet() {
  const list = await listChats();
  openSheet(`<div class="row spread"><h2>Rozmowy</h2><button class="chip primary" data-close data-act="chat-new">${icon('plus', 14)} Nowa</button></div>
    <div class="hist">${list.length ? list.map((c) => `<div class="h-row ${chat && c.id === chat.id ? 'on' : ''}">
      <button class="h-main" data-open="${c.id}"><b>${esc(c.title)}</b><small>${ago(c.ts)} · ${c.messages.length} wiad.</small></button>
      <button class="star" data-del="${c.id}" aria-label="Usuń rozmowę">${icon('trash-2', 16)}</button></div>`).join('') : '<p class="hint">Brak zapisanych rozmów.</p>'}</div>`,
  (sh, close) => sh.addEventListener('click', async (e) => {
    const o = e.target.closest('[data-open]'), d = e.target.closest('[data-del]');
    if (o) { if (isStreaming()) return toast('Poczekaj na koniec odpowiedzi'); localStorage.setItem(CUR, o.dataset.open); chat = null; close(); ACT.__route(); }
    if (d && confirm('Usunąć tę rozmowę?')) {
      await delChat(d.dataset.del); d.closest('.h-row').remove();
      if (chat?.id === d.dataset.del) { chat = newChat(); ACT.__route(); }
    }
  }));
}
function modelSheet() {
  const list = providers.list(); const p = provider();
  if (!list.length) return openSetup();
  openSheet(`<h2>Model i instrukcja</h2>
    <label>Dostawca<div class="chips wrap" id="msp">${list.map((x) => `<button type="button" class="chip ${p && x.id === p.id ? 'primary' : ''}" data-pid="${x.id}">${esc(x.name)}</button>`).join('')}</div></label>
    <label>Model<input id="msm" list="msml" value="${esc(modelName())}" autocapitalize="off" spellcheck="false" /></label>
    <datalist id="msml">${(p?.models || []).map((m) => `<option value="${esc(m)}">`).join('')}</datalist>
    <label>Instrukcja systemowa dla tej rozmowy<textarea id="mss" rows="4" placeholder="${esc(settings.get().system)}">${esc(chat.system ?? '')}</textarea></label>
    <p class="hint">Puste pole = domyślna instrukcja z ustawień.</p>
    <div class="row end"><a class="chip" href="#/settings" data-close>${icon('sliders', 14)} Dostawcy i klucze</a><button class="chip primary" id="mssave">${icon('save', 14)} Zapisz</button></div>`,
  (sh, close) => {
    let pid = p?.id;
    $('#msp', sh).onclick = (e) => { const b = e.target.closest('[data-pid]'); if (!b) return; pid = b.dataset.pid; sh.querySelectorAll('[data-pid]').forEach((x) => x.classList.toggle('primary', x === b)); const np = providers.get(pid); $('#msm', sh).value = np.model; $('#msml', sh).innerHTML = (np.models || []).map((m) => `<option value="${esc(m)}">`).join(''); };
    $('#mssave', sh).onclick = () => {
      const np = providers.get(pid); const model = $('#msm', sh).value.trim();
      providers.setActive(pid); chat.providerId = pid;
      chat.model = model && model !== np.model ? model : null;
      if (model && !chat.messages.length) providers.setModel(pid, model);
      const sys = $('#mss', sh).value.trim(); chat.system = sys || null;
      persist(); close(); ACT.__route();
    };
  });
}
function promptPicker() {
  const list = prompts.get().sort((a, b) => b.fav - a.fav || (b.uses || 0) - (a.uses || 0));
  openSheet(`<h2>Wstaw prompt</h2><div class="hist">${list.map((x) => `<button class="h-main pp" data-pick="${x.id}"><b>${x.fav ? '⭐ ' : ''}${esc(x.title)}</b><small>${esc(x.text.trim().slice(0, 80))}</small></button>`).join('')}</div>
    <div class="row end"><a class="chip" href="#/prompts" data-close>${icon('bookmark', 14)} Zarządzaj</a></div>`,
  (sh, close) => sh.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    insertPrompt(b.dataset.pick); close();
  }));
}
function insertPrompt(id) {
  const a = prompts.get(); const pr = a.find((x) => x.id === id); if (!pr) return;
  pr.uses = (pr.uses || 0) + 1; prompts.set(a);
  const ta = $('#cin'); ta.value = pr.text + (ta.value ? ta.value : ''); autosize(ta); ta.focus();
  ta.setSelectionRange(pr.text.length, pr.text.length);
}


/** Odpowiedź Grok Bota z Workera → wątek, z którego poszło pytanie (po id), inaczej bieżący czat. */
export async function deliverBotReply(r) {
  let target = null, mem = false;
  const cid = pending.chatOf(r.id) || localStorage.getItem(CUR);
  if (chat && cid && chat.id === cid) { target = chat; mem = true; }
  else if (cid) target = await getChat(cid).catch(() => null);
  if (!target) { target = newChat(); target.title = 'Grok Bot'; if (!localStorage.getItem(CUR)) localStorage.setItem(CUR, target.id); }
  const msgs = target.messages;
  let at = msgs.findIndex((m) => m.role === 'bridge' && m.botId === r.id);
  if (at >= 0) msgs[at].done = true;
  else at = msgs.findIndex((m) => m.role === 'user' && m.botId === r.id);
  const reply = { role: 'assistant', content: r.text, model: 'Grok Bot', fromBot: true, botId: r.id, ts: r.ts || Date.now() };
  if (at >= 0) msgs.splice(at + 1, 0, reply); else msgs.push(reply);
  target.ts = Date.now();
  pending.remove(r.id);
  await saveChat(target);
  const visible = document.body.dataset.screen === 'chat' && chat && chat.id === target.id;
  if (visible) { await mdReady(); const st = nearBottom(); drawMessages(false); if (st) toBottom(true); }
  else if (document.body.dataset.screen === 'chat' && !isStreaming()) { /* inny czat otwarty – zobaczysz w historii */ }
  if (!mem && chat && chat.id === target.id) chat.messages = msgs;
  buzz(15);
  window.dispatchEvent(new Event('gc:reply'));
  if (document.visibilityState === 'visible') toast('Odpowiedź Grok Bota'); else notifyReply(r.text);
}

async function dispatchBot(text, images = []) {
  askNotifyOnce();
  if (!bot.ready()) { toast('Najpierw wklej sekret mostu w Ustawieniach → Grok Bot'); location.hash = '#/settings'; return; }
  if (pin.enabled() && !pin.isUnlocked()) { const { askPin } = await import('./settings.js'); if (!(await askPin('unlock'))) return; }
  const links = [];
  let body = text || '';
  if (images.length) body = (body ? body + '\n\n' : '') + '(Dołączono obraz w aplikacji – most Grok Bota nie przesyła plików, tylko tę notatkę.)';
  try {
    const r = await sendToBot({ text: body || '(pusta wiadomość)', links, chatId: chat.id });
    chat.messages.push({ role: 'user', content: text, images, ts: Date.now(), botId: r.id });
    chat.messages.push({ role: 'bridge', content: r.queued ? ('Brak sieci – wiadomość czeka w kolejce. ' + BOT_OK) : BOT_OK, botId: r.id, queuedMsg: !!r.queued && !pending.has(r.id), ts: Date.now() });
    if (chat.title === 'Nowy czat') chat.title = (text || 'Do Grok Bota').replace(/\s+/g, ' ').slice(0, 48);
    localStorage.setItem(CUR, chat.id);
    await persist(); drawMessages();
    toast(r.queued ? 'Zapisano w kolejce (brak sieci)' : 'Wysłano do Grok Bota');
  } catch (e) { toast(e.message); }
}

export default {
  render, mount, unmount, keepScroll: true,
  actions: {
    'chat-setup': () => openSetup(),
    dest(el) { settings.set({ dest: el.dataset.k }); ACT.__route(); },
    async 'm-bot'(el) {
      const m = chat.messages[+el.dataset.i]; if (!m?.content) return;
      if (!bot.ready()) { toast('Najpierw wklej sekret mostu w Ustawieniach → Grok Bot'); location.hash = '#/settings'; return; }
      if (pin.enabled() && !pin.isUnlocked()) { const { askPin } = await import('./settings.js'); if (!(await askPin('unlock'))) return; }
      try {
        const r = await sendToBot({ text: m.content, title: m.role === 'assistant' ? 'Odpowiedź z czatu API' : 'Wiadomość z czatu', chatId: chat.id });
        toast(r.queued ? 'Zapisano w kolejce (brak sieci). Odpowiedź pojawi się w czacie Grok Bota.' : BOT_OK);
      } catch (e) { toast(e.message); }
    },
    'chat-new'() { if (isStreaming()) return toast('Poczekaj na koniec odpowiedzi lub zatrzymaj'); chat = newChat(); attachments = []; localStorage.removeItem(CUR); if (location.hash.replace(/^#\/?/, '') === '') ACT.__route(); else location.hash = '#/'; },
    'chat-list': () => historySheet(),
    'chat-model': () => modelSheet(),
    'chat-prompts': () => promptPicker(),
    'chat-prompt': (el) => insertPrompt(el.dataset.id),
    'chat-sugg'(el) { const ta = $('#cin'); ta.value = el.textContent.trim(); autosize(ta); $('#cbar').requestSubmit(); },
    'chat-attach': () => $('#cfile').click(),
    'att-del'(el) { attachments.splice(+el.dataset.i, 1); $('#att').innerHTML = attHtml(); },
    'chat-mic'() { if (isDictating()) { stopDictation(); micUi(false); } else startDictation($('#cin'), micUi); },
    async 'm-copy'(el) { toast((await copy(chat.messages[+el.dataset.i].content)) ? 'Skopiowano' : 'Nie udało się skopiować'); },
    'm-edit'(el) {
      if (isStreaming()) return;
      const i = +el.dataset.i; const m = chat.messages[i];
      const ta = $('#cin'); ta.value = m.content; autosize(ta); ta.focus();
      attachments = [...(m.images || [])]; $('#att').innerHTML = attHtml();
      chat.messages.splice(i); persist(); drawMessages(false);
    },
    'm-regen': () => regenerate(),
    async 'code-copy'(el) { const code = el.parentElement.querySelector('code')?.innerText || el.parentElement.innerText; toast((await copy(code)) ? 'Skopiowano kod' : 'Nie udało się skopiować'); }
  }
};
