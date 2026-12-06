// Ekran „Firma”: stan wszystkich działów (dane z Workera GET /firma), odświeżany przy każdym otwarciu.
import { $, esc, icon, ACT, toast, openSheet, ago, buzz } from '../core.js';
import { read, write, settings } from '../store.js';
import { bot, sendToBot, inboxId, proxyBase, pending } from '../bot.js';
import { pin } from '../providers.js';

const KC = 'gc.firma';
const STATE = { ok: ['ok', 'w porządku'], busy: ['busy', 'pracuje'], attention: ['attention', 'wymaga uwagi'], idle: ['idle', 'czeka'] };
let data = read(KC, null);        // { updated, departments, fetched }
let status = 'idle';              // idle | loading | forbidden | error | offline
let timer = null, ticker = null, onVis = null, busy = false;

const list = () => (data?.departments || []);
const stOf = (d) => STATE[d.state] || STATE.idle;
const routines = () => (data?.routines?.items || []);
const profileRows = () => (data?.profile?.rows || []);
const LAST = { succeeded: ['ok', 'udane'], running: ['busy', 'w toku'], failed: ['attention', 'błąd'], '': ['idle', 'jeszcze nie było'] };

// Następne uruchomienie liczone w telefonie z crona (np. „CRON_TZ=Europe/Berlin 0 10 * * *”), żeby nie starzało się.
function nextFromCron(cron) {
  const m = /(\d+) (\d+) \* \* (\S+)$/.exec(cron || ''); if (!m) return 0;
  const min = +m[1], hr = +m[2], dw = m[3];
  const okDay = (d) => dw === '*' || (dw === '1-5' ? d >= 1 && d <= 5 : dw.split(',').map(Number).includes(d));
  for (let i = 0; i < 8; i++) {
    const t = new Date(); t.setDate(t.getDate() + i); t.setHours(hr, min, 0, 0);
    if (t.getTime() > Date.now() && okDay(t.getDay())) return t.getTime();
  }
  return 0;
}
const fmtWhen = (ts) => ts ? new Date(ts).toLocaleString('pl-PL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
function routineRow(r) {
  const [k, lab] = r.state === 'paused' ? ['idle', 'wstrzymana'] : (LAST[r.last] || LAST['']);
  const nx = r.state === 'paused' ? 0 : (nextFromCron(r.cron) || r.next);
  return `<button class="rt glass ${k}" data-act="routine" data-id="${esc(r.id)}" aria-label="${esc(r.name)} – ${lab}">
    <span class="d-dot ${k}"></span>
    <span class="rt-m"><b>${esc(r.name)}</b><small>${esc(r.bot || '')} · ${esc(r.trigger || '')}</small>
    <small class="rt-s">${r.state === 'paused' ? 'Wstrzymana' : 'Aktywna'} · ostatnio: ${lab}${r.lastAt ? ' (' + ago(r.lastAt) + ')' : ''}${nx ? ' · następnie ' + fmtWhen(nx) : ''}</small></span>
    ${icon('chevron-right', 16)}</button>`;
}
function routinesSection() {
  const l = routines(); if (!l.length && !data?.routines) return '';
  const on = l.filter((r) => r.state !== 'paused').length;
  return `<div class="sec-h"><h2>Rutyny</h2><span class="muted small">${on}/${l.length} aktywne</span></div>
    <section class="rts">${l.length ? l.map(routineRow).join('') : '<p class="empty-s">Brak rutyn.</p>'}</section>
    <p class="f-foot muted small">${data.routines.updated ? 'Stan rutyn z ' + ago(data.routines.updated) : ''} · <button class="link" data-act="routines-refresh">Poproś o świeży stan</button></p>`;
}
function profileSection() {
  const rows = profileRows(); if (!rows.length) return '';
  const groups = [...new Set(rows.map((r) => r.g || ''))];
  return `<div class="sec-h"><h2>Profil</h2>${data.profile.updated ? `<span class="muted small">${ago(data.profile.updated)}</span>` : ''}</div>
    <section class="pf glass">${groups.map((g) => `${g ? `<p class="pf-g">${esc(g)}</p>` : ''}<dl>${rows.filter((r) => (r.g || '') === g).map((r) => `<dt>${esc(r.k)}</dt><dd>${esc(r.v)}</dd>`).join('')}</dl>`).join('')}</section>`;
}

function summary() {
  const c = { ok: 0, busy: 0, attention: 0, idle: 0 };
  list().forEach((d) => { c[STATE[d.state] ? d.state : 'idle']++; });
  const parts = [];
  if (c.attention) parts.push(`<span class="sm attention"><i></i>${c.attention} wymaga uwagi</span>`);
  if (c.busy) parts.push(`<span class="sm busy"><i></i>${c.busy} pracuje</span>`);
  parts.push(`<span class="sm ok"><i></i>${c.ok} ok</span>`);
  parts.push(`<span class="sm idle"><i></i>${c.idle} czeka</span>`);
  return parts.join('');
}
function card(d) {
  const [k, label] = stOf(d);
  const items = (d.items || []).slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('');
  const more = (d.items || []).length > 3 ? `<li class="more">+${d.items.length - 3} więcej</li>` : '';
  return `<button class="dept glass ${k}" data-act="dept" data-id="${esc(d.id)}" aria-label="${esc(d.name)} – ${label}">
    <div class="d-top"><span class="d-em">${esc(d.emoji || '🏢')}</span><span class="d-dot ${k}" title="${label}"></span></div>
    <b class="d-name">${esc(d.name)}</b>
    <span class="d-role">${esc(d.role || '')}</span>
    <p class="d-status">${esc(d.status || '—')}</p>
    ${items || more ? `<ul class="d-items">${items}${more}</ul>` : ''}
    <small class="d-up" data-ts="${d.updated || 0}">${d.updated ? ago(d.updated) : ''}</small></button>`;
}
function banner() {
  if (status === 'forbidden') return `<div class="f-banner glass"><b>Firma jeszcze się nie połączyła z tą aplikacją.</b><p>Wyślij bota pierwszą wiadomość – gdy odpowie, ten ekran odblokuje się sam.</p><button class="chip primary" data-act="firma-connect">${icon('send', 14)} Połącz z firmą</button></div>`;
  if (status === 'error') return `<div class="f-banner glass warn"><b>Nie udało się pobrać stanu.</b><p>Pokazuję ostatnie znane dane. Spróbuję ponownie.</p></div>`;
  if (status === 'offline') return `<div class="f-banner glass warn"><b>Brak sieci.</b><p>Pokazuję ostatnie znane dane.</p></div>`;
  if (!proxyBase()) return `<div class="f-banner glass warn"><b>Brak adresu proxy.</b><p>Uzupełnij „Proxy” w Ustawieniach → Grok Bot (most).</p></div>`;
  return '';
}
function waitBar() {
  return pending.active().length ? `<div class="f-wait"><div class="typing"><i></i><i></i><i></i></div><span>czekam na odpowiedź bota… <a class="link" href="#/">czat</a></span></div>` : '';
}
function body() {
  const l = list();
  return `${banner()}${waitBar()}
    ${l.length ? `<div class="f-sum">${summary()}</div><section class="depts">${l.map(card).join('')}</section>` : (status === 'loading' ? `<div class="f-skel"><i></i><i></i><i></i><i></i></div>` : '')}
    <p class="f-foot muted small">${data?.fetched ? 'Sprawdzono ' + ago(data.fetched) : ''}</p>
    ${routinesSection()}${profileSection()}`;
}
function draw() { const el = $('#f-body'); if (el) el.innerHTML = body(); const b = $('#f-ref'); if (b) b.classList.toggle('spin', status === 'loading'); }

export async function refresh(force) {
  const px = proxyBase();
  if (busy || !px) { draw(); return; }
  if (!force && data?.fetched && Date.now() - data.fetched < 8000) return;
  busy = true; status = 'loading'; draw();
  try {
    if (!navigator.onLine) { status = 'offline'; return; }
    const res = await fetch(`${px}/firma?inbox=${encodeURIComponent(inboxId())}`, { cache: 'no-store' });
    if (res.status === 403) { status = 'forbidden'; return; }
    if (!res.ok) { status = 'error'; return; }
    const j = await res.json();
    if (Array.isArray(j.departments) && j.departments.length) {
      data = { updated: j.updated, departments: j.departments, profile: j.profile || data?.profile, routines: j.routines || data?.routines, fetched: Date.now() }; write(KC, data);
      // Imię do powitania z profilu firmy, jeśli w ustawieniach jeszcze puste.
      const nick = (j.profile?.rows || []).find((r) => /^Imię \(na co dzień\)/.test(r.k))?.v;
      if (nick && !settings.get().name) settings.set({ name: nick });
    }
    else data = { ...(data || {}), departments: data?.departments || [], fetched: Date.now() };
    status = 'idle';
  } catch { status = navigator.onLine ? 'error' : 'offline'; }
  finally { busy = false; draw(); }
}

function render() {
  return `
  <header class="top">
    <div><p class="eyebrow">Firma MonReLeff</p><h1>Działy <span class="wave">🏢</span></h1></div>
    <div class="f-btns"><button class="round" id="f-ref" data-act="firma-refresh" aria-label="Odśwież">${icon('refresh-cw', 20)}</button></div>
  </header>
  <div id="f-ptr" class="f-ptr" aria-hidden="true">${icon('refresh-cw', 18)}</div>
  <div id="f-body">${body()}</div>
  <button class="upgrade glass" data-act="firma-upgrade"><span class="a-ic">${icon('zap', 22)}</span><span><b>Ulepsz aplikację</b><small>Napisz, co zmienić – Big Boss to wdroży, a aplikacja sama się zaktualizuje</small></span></button>`;
}

let startY = null, pulled = 0;
const ts = (e) => { if (scrollY <= 0 && !busy) { startY = e.touches[0].clientY; pulled = 0; } };
const tm = (e) => { if (startY === null) return; pulled = Math.max(0, e.touches[0].clientY - startY); const p = $('#f-ptr'); if (p) { p.style.height = Math.min(pulled / 2, 56) + 'px'; p.style.opacity = Math.min(pulled / 120, 1); } };
const te = () => { const p = $('#f-ptr'); if (p) { p.style.height = ''; p.style.opacity = ''; } if (startY !== null && pulled > 110) { buzz(10); refresh(true); } startY = null; };

function mount() {
  refresh(true);
  clearInterval(timer); timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(true); }, 60000);
  clearInterval(ticker); ticker = setInterval(() => { draw(); document.querySelectorAll('.d-up[data-ts]').forEach((e) => { const t = +e.dataset.ts; if (t) e.textContent = ago(t); }); }, 30000);
  onVis = () => { if (document.visibilityState === 'visible') refresh(true); };
  document.addEventListener('visibilitychange', onVis); addEventListener('focus', onVis);
  addEventListener('gc:reply', draw); addEventListener('gc:pending', draw);
  addEventListener('touchstart', ts, { passive: true }); addEventListener('touchmove', tm, { passive: true }); addEventListener('touchend', te);
}
function unmount() {
  clearInterval(timer); clearInterval(ticker);
  document.removeEventListener('visibilitychange', onVis); removeEventListener('focus', onVis);
  removeEventListener('gc:reply', draw); removeEventListener('gc:pending', draw);
  removeEventListener('touchstart', ts); removeEventListener('touchmove', tm); removeEventListener('touchend', te);
}

async function ensureBot() {
  if (!bot.ready()) { toast('Najpierw wklej sekret mostu w Ustawieniach → Grok Bot'); location.hash = '#/settings'; return false; }
  if (pin.enabled() && !pin.isUnlocked()) { const { askPin } = await import('./settings.js'); if (!(await askPin('unlock'))) return false; }
  return true;
}
async function send(text, title) {
  if (!(await ensureBot())) return false;
  try {
    const r = await sendToBot({ text, title });
    toast(r.queued ? 'Zapisano w kolejce (brak sieci)' : 'Wysłano. Odpowiedź wróci do aplikacji.');
    draw();
    return true;
  } catch (e) { toast(e.message); return false; }
}
function deptSheet(d) {
  const [k, label] = stOf(d);
  openSheet(`<div class="ds-h"><span class="d-em big">${esc(d.emoji || '🏢')}</span><div><h2>${esc(d.name)}</h2><p class="muted small">${esc(d.role || '')}</p></div></div>
    <p class="ds-st"><span class="d-dot ${k}"></span><b>${label}</b>${d.updated ? ` · ${ago(d.updated)}` : ''}</p>
    <p class="ds-t">${esc(d.status || '—')}</p>
    ${(d.items || []).length ? `<ul class="ds-items">${d.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <label class="block">Zleć dziale „${esc(d.name)}”<textarea id="ds-in" rows="3" placeholder="Co ma zrobić?" aria-label="Zlecenie"></textarea></label>
    <div class="row end"><button class="chip" data-close>Zamknij</button><button class="chip primary" id="ds-go">${icon('send', 14)} Zleć</button></div>`,
  (sh, close) => {
    $('#ds-go', sh).onclick = async () => {
      const v = $('#ds-in', sh).value.trim(); if (!v) return toast('Napisz, co zlecić');
      if (await send(`DZIAŁ ${d.name}: ${v}`, 'Zlecenie dla działu ' + d.name)) close();
    };
  });
}
function routineSheet(r) {
  const [k, lab] = r.state === 'paused' ? ['idle', 'wstrzymana'] : (LAST[r.last] || LAST['']);
  const nx = r.state === 'paused' ? 0 : (nextFromCron(r.cron) || r.next);
  openSheet(`<div class="ds-h"><span class="d-em big">${icon('clock', 30)}</span><div><h2>${esc(r.name)}</h2><p class="muted small">${esc(r.bot || '')}</p></div></div>
    <p class="ds-st"><span class="d-dot ${k}"></span><b>${r.state === 'paused' ? 'Wstrzymana' : 'Aktywna'}</b></p>
    <ul class="ds-items">
      <li>Kiedy: ${esc(r.trigger || '—')}</li>
      <li>Ostatnie uruchomienie: ${lab}${r.lastAt ? ' · ' + fmtWhen(r.lastAt) : ''}</li>
      ${nx ? `<li>Następne: ${fmtWhen(nx)}</li>` : ''}
      ${r.stage ? `<li>Etap: ${esc(r.stage)}</li>` : ''}
    </ul>
    <label class="block">Polecenie dla tej rutyny<textarea id="rt-in" rows="3" placeholder="np. wstrzymaj do poniedziałku" aria-label="Polecenie"></textarea></label>
    <div class="row end"><button class="chip" data-close>Zamknij</button><button class="chip primary" id="rt-go">${icon('send', 14)} Wyślij</button></div>`,
  (sh, close) => {
    $('#rt-go', sh).onclick = async () => {
      const v = $('#rt-in', sh).value.trim(); if (!v) return toast('Napisz polecenie');
      if (await send(`RUTYNA „${r.name}” (${r.bot}): ${v}`, 'Rutyna ' + r.name)) close();
    };
  });
}
function upgradeSheet() {
  openSheet(`<h2>Ulepsz aplikację</h2>
    <p class="muted small">Napisz, co ma być inaczej. Big Boss wdroży zmianę, a aplikacja zaktualizuje się sama przy następnym otwarciu.</p>
    <label class="block"><textarea id="up-in" rows="4" placeholder="np. dodaj ciemniejszy motyw dla kart" aria-label="Co ulepszyć"></textarea></label>
    <div class="row end"><button class="chip" data-close>Anuluj</button><button class="chip primary" id="up-go">${icon('send', 14)} Wyślij</button></div>`,
  (sh, close) => {
    $('#up-go', sh).onclick = async () => {
      const v = $('#up-in', sh).value.trim(); if (!v) return toast('Napisz, co ulepszyć');
      if (await send(`ULEPSZ APLIKACJĘ: ${v}`, 'Ulepszenie aplikacji')) close();
    };
  });
}

export default {
  render, mount, unmount,
  actions: {
    'firma-refresh': () => { buzz(8); refresh(true); },
    dept(el) { const d = list().find((x) => x.id === el.dataset.id); if (d) deptSheet(d); },
    'firma-upgrade': () => upgradeSheet(),
    routine(el) { const r = routines().find((x) => x.id === el.dataset.id); if (r) routineSheet(r); },
    async 'routines-refresh'() { await send('ODŚWIEŻ RUTYNY I PROFIL: zaktualizuj w aplikacji stan wszystkich rutyn i dane profilu.', 'Odświeżenie rutyn'); },
    async 'firma-connect'() { await send('Rejestracja skrzynki aplikacji: odpowiedz jednym słowem „OK”.', 'Połączenie z firmą'); }
  }
};
