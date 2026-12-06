import { $, esc, icon, ACT, toast, openSheet, applyAccent, applyPerf, isLowEnd, state } from '../core.js';
import { settings, ACCENTS, exportAll, importAll, resetAll, DEFAULT_SYSTEM } from '../store.js';
import { listInbox, clearInbox, listChats, clearChats } from '../idb.js';
import { providers, PRESETS, pin, getKey, packKey, maskKey } from '../providers.js';
import { bot, botSecret, sendToBot, DEFAULT_BOT_URL, CORS_HINT } from '../bot.js';
import { listModels } from '../llm.js';

const rerender = () => ACT.__route();

export const KEY_WARNING = `<div class="warn">${icon('alert-triangle', 18)}<div><b>Twój klucz API zostaje tylko na tym telefonie.</b>
  Jest zapisany w pamięci przeglądarki (localStorage) i wysyłany wyłącznie bezpośrednio do wybranego dostawcy. Nie trafia na żaden serwer tej aplikacji ani do GitHuba.
  Każdy, kto ma dostęp do odblokowanego telefonu, może go jednak odczytać – ustaw PIN, nie udostępniaj klucza i ustaw limit wydatków w konsoli dostawcy. Za zużycie płacisz u dostawcy.</div></div>`;

/** Arkusz dodawania / edycji dostawcy AI. */
export function providerSheet(existing, onDone) {
  const isNew = !existing;
  let p = existing ? { ...existing } : { preset: 'xai', ...structuredClone(PRESETS.xai), name: PRESETS.xai.name, key: null };
  const presetChips = () => Object.entries(PRESETS).map(([k, v]) => `<button type="button" class="chip ${p.preset === k ? 'primary' : ''}" data-preset="${k}">${esc(v.name)}</button>`).join('');
  openSheet(`
    <h2>${isNew ? 'Połącz dostawcę AI' : 'Edytuj dostawcę'}</h2>
    <p class="hint">Czat działa z każdym API zgodnym z OpenAI (/chat/completions). Na start: <b>xAI</b> – modele Grok.</p>
    <div class="chips wrap" id="pp">${presetChips()}</div>
    <label>Nazwa<input id="pn" value="${esc(p.name)}" /></label>
    <label>Adres API (base URL)<input id="pu" value="${esc(p.baseUrl)}" inputmode="url" placeholder="https://…/v1" autocapitalize="off" spellcheck="false" /></label>
    <label>Klucz API <span class="muted" id="kurl">${p.keyUrl ? `– zdobędziesz go na <a class="link" href="${esc(p.keyUrl)}" target="_blank" rel="noopener">${esc(p.keyUrl.replace('https://', ''))}</a>` : ''}</span>
      <div class="pw"><input id="pk" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${p.key ? esc(maskKey(p)) + ' (zostaw puste, by nie zmieniać)' : 'xai-…'}" />
      <button type="button" class="round" id="peye" aria-label="Pokaż klucz">${icon('eye', 18)}</button></div></label>
    <label>Model<div class="pw"><input id="pm" value="${esc(p.model)}" list="pml" placeholder="np. grok-4.7" autocapitalize="off" spellcheck="false" />
      <button type="button" class="round" id="pfetch" aria-label="Pobierz listę modeli">${icon('refresh-cw', 18)}</button></div></label>
    <datalist id="pml">${(p.models || []).map((m) => `<option value="${esc(m)}">`).join('')}</datalist>
    <div class="row spread"><div><b class="small">Model rozumie obrazy</b><p class="hint">Pozwala dołączać zdjęcia (np. grok-4.7)</p></div>
      <button type="button" class="switch ${p.vision ? 'on' : ''}" id="pv" aria-label="Obsługa obrazów"><i></i></button></div>
    ${KEY_WARNING}
    <p id="pstat" class="hint"></p>
    <div class="row end">${!isNew ? `<button type="button" class="chip danger" id="pdel">${icon('trash-2', 14)} Usuń</button>` : ''}
      <button type="button" class="chip" id="ptest">${icon('zap', 14)} Testuj</button>
      <button type="button" class="chip primary" id="psave">${icon('save', 14)} Zapisz</button></div>`,
  (sh, close) => {
    const stat = (t, ok) => { const e = $('#pstat', sh); e.textContent = t; e.className = 'hint ' + (ok === true ? 'ok' : ok === false ? 'bad' : ''); };
    const collect = async () => {
      p.name = $('#pn', sh).value.trim() || PRESETS[p.preset]?.name || 'Dostawca';
      p.baseUrl = $('#pu', sh).value.trim().replace(/\/+$/, '');
      p.model = $('#pm', sh).value.trim();
      const k = $('#pk', sh).value.trim();
      if (k) p.key = await packKey(k);
      return p;
    };
    const keyNow = async () => $('#pk', sh).value.trim() || (p.key ? await getKey(p) : '');
    $('#pp', sh).onclick = (e) => {
      const b = e.target.closest('[data-preset]'); if (!b) return;
      const pr = PRESETS[b.dataset.preset];
      p = { ...p, preset: b.dataset.preset, name: pr.name, baseUrl: pr.baseUrl, model: pr.model, models: [...pr.models], vision: pr.vision, keyUrl: pr.keyUrl };
      $('#pp', sh).innerHTML = presetChips(); $('#pn', sh).value = p.name; $('#pu', sh).value = p.baseUrl; $('#pm', sh).value = p.model;
      $('#pml', sh).innerHTML = p.models.map((m) => `<option value="${esc(m)}">`).join('');
      $('#pv', sh).classList.toggle('on', !!p.vision);
      $('#kurl', sh).innerHTML = pr.keyUrl ? `– zdobędziesz go na <a class="link" href="${esc(pr.keyUrl)}" target="_blank" rel="noopener">${esc(pr.keyUrl.replace('https://', ''))}</a>` : '';
    };
    $('#peye', sh).onclick = () => { const i = $('#pk', sh); i.type = i.type === 'password' ? 'text' : 'password'; };
    $('#pv', sh).onclick = (e) => { p.vision = !p.vision; e.currentTarget.classList.toggle('on', p.vision); };
    $('#pfetch', sh).onclick = async () => {
      try {
        stat('Pobieram listę modeli…');
        const models = await listModels({ baseUrl: $('#pu', sh).value.trim(), key: await keyNow() });
        p.models = models; $('#pml', sh).innerHTML = models.map((m) => `<option value="${esc(m)}">`).join('');
        stat(`Dostępne modele (${models.length}): ${models.slice(0, 12).join(', ')}${models.length > 12 ? '…' : ''}`, true);
      } catch (e) { stat(e.message === 'LOCKED' ? 'Najpierw odblokuj PIN' : e.message, false); }
    };
    $('#ptest', sh).onclick = async () => {
      try {
        stat('Sprawdzam połączenie…');
        const { streamChat } = await import('../llm.js');
        let out = '';
        for await (const c of streamChat({ baseUrl: $('#pu', sh).value.trim(), key: await keyNow(), model: $('#pm', sh).value.trim(), messages: [{ role: 'user', content: 'Odpowiedz jednym słowem: działa?' }] })) out += c.content;
        stat('Połączenie działa ✓ Odpowiedź: ' + out.trim().slice(0, 80), true);
      } catch (e) { stat(e.message === 'LOCKED' ? 'Najpierw odblokuj PIN' : e.message, false); }
    };
    $('#psave', sh).onclick = async () => {
      try {
        await collect();
        if (!p.baseUrl) return stat('Podaj adres API', false);
        if (!p.model) return stat('Podaj nazwę modelu', false);
        if (!p.key && p.preset !== 'custom') return stat('Wklej klucz API', false);
        providers.upsert(p); providers.setActive(p.id);
        close(); toast('Zapisano dostawcę ' + p.name); onDone ? onDone(p) : rerender();
      } catch (e) { stat(e.message === 'LOCKED' ? 'Klucze są zabezpieczone PIN-em – najpierw odblokuj' : e.message, false); }
    };
    $('#pdel', sh) && ($('#pdel', sh).onclick = () => { if (confirm('Usunąć tego dostawcę i jego klucz z telefonu?')) { providers.remove(p.id); close(); onDone ? onDone() : rerender(); } });
  });
}

/** Arkusz z prośbą o PIN. Zwraca Promise<boolean>. */
export function askPin(mode = 'unlock') {
  return new Promise((resolve) => {
    let done = false;
    const close = openSheet(`<h2>${mode === 'set' ? 'Ustaw PIN do kluczy' : 'Odblokuj klucze API'}</h2>
      <p class="hint">${mode === 'set' ? 'Klucze zostaną zaszyfrowane (AES-GCM). PIN-u nie da się odzyskać – w razie zapomnienia usuń dostawcę i wklej klucz ponownie.' : 'Klucze są zaszyfrowane PIN-em. Pozostaną odblokowane do zamknięcia aplikacji.'}</p>
      <input id="pin1" type="password" inputmode="numeric" autocomplete="off" placeholder="PIN (min. 4 cyfry)" aria-label="PIN" />
      ${mode === 'set' ? '<input id="pin2" type="password" inputmode="numeric" autocomplete="off" placeholder="Powtórz PIN" aria-label="Powtórz PIN" />' : ''}
      <p id="pinerr" class="hint bad"></p>
      <div class="row end"><button class="chip" data-close>Anuluj</button><button class="chip primary" id="pinok">${icon(mode === 'set' ? 'lock' : 'unlock', 14)} OK</button></div>`,
    (sh, cl) => {
      setTimeout(() => $('#pin1', sh)?.focus(), 300);
      const ok = async () => {
        const v = $('#pin1', sh).value;
        if (v.length < 4) return ($('#pinerr', sh).textContent = 'Minimum 4 znaki');
        if (mode === 'set') {
          if (v !== $('#pin2', sh).value) return ($('#pinerr', sh).textContent = 'PIN-y się różnią');
          await pin.enable(v);
        } else if (!(await pin.unlock(v))) return ($('#pinerr', sh).textContent = 'Nieprawidłowy PIN');
        done = true; cl(); resolve(true);
      };
      $('#pinok', sh).onclick = ok;
      sh.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
      $('.scrim').addEventListener('click', () => !done && resolve(false));
      sh.querySelector('[data-close]').addEventListener('click', () => !done && resolve(false));
    });
  });
}

function render() {
  const s = settings.get();
  const list = providers.list(); const act = providers.active();
  return `
  <header class="top"><div><p class="eyebrow">Personalizacja</p><h1>Ustawienia</h1></div></header>
  <section class="card glass" id="providers"><div class="row spread"><h3>Czat AI – dostawcy</h3>
    <button class="chip primary" data-act="prov-add">${icon('plus', 14)} Dodaj</button></div>
    ${list.length ? list.map((p) => `<div class="prov ${act && act.id === p.id ? 'on' : ''}">
        <button class="prov-main" data-act="prov-use" data-id="${p.id}"><span class="dot"></span><span><b>${esc(p.name)}</b><small>${esc(p.model || '—')} · ${esc(maskKey(p))}</small></span></button>
        <button class="round" data-act="prov-edit" data-id="${p.id}" aria-label="Edytuj ${esc(p.name)}">${icon('edit-2', 16)}</button></div>`).join('')
      : `<p class="hint">Brak dostawcy. Dodaj klucz API xAI, aby rozmawiać z modelami Grok bezpośrednio w aplikacji.</p>`}
    <p class="hint">To czat z <b>modelami Grok przez API xAI</b> (lub innym dostawcą) – nie z asystentem Grok Bot.</p></section>
  <section class="card glass" id="grokbot"><h3>Grok Bot (most)</h3>
    <p class="hint">Wysyła treść do Twojej rutyny Grok Bota. <b>Odpowiedź wróci do tej aplikacji</b> (do czatu, z powiadomieniem), o ile rutyna odpowiada przez Workera. Adres i sekret skopiujesz z panelu rutyny. Sekret zostaje tylko na telefonie, jest objęty PIN-em i nie trafia do kopii zapasowej.</p>
    <label class="block">Adres webhooka<input id="bot-url" value="${esc(bot.get().url || DEFAULT_BOT_URL)}" inputmode="url" autocapitalize="off" spellcheck="false" aria-label="Adres webhooka" /></label>
    <label class="block">Sekret (Bearer)<div class="pw"><input id="bot-sec" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${bot.get().secret ? esc(maskKey({ key: bot.get().secret })) + ' (zostaw puste, by nie zmieniać)' : 'wklej sekret rutyny'}" aria-label="Sekret webhooka" />
      <button type="button" class="round" data-act="bot-eye" aria-label="Pokaż sekret">${icon('eye', 18)}</button></div></label>
    <label class="block">Proxy (opcjonalnie)<input id="bot-proxy" value="${esc(bot.get().proxy || '')}" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="https://…workers.dev" aria-label="Adres proxy" /></label>
    <p class="hint">Webhook Grok Bota <b>nie pozwala na wywołania z przeglądarki (CORS)</b>. Wklej tu adres wdrożonego Workera z pliku <code>proxy/cloudflare-worker.js</code> – bez niego wysyłanie z telefonu się nie uda.</p>
    <p id="bot-stat" class="hint"></p>
    <div class="row"><button class="chip" data-act="bot-save">${icon('save', 14)} Zapisz most</button>
      <button class="chip" data-act="bot-test">${icon('zap', 14)} Testuj</button></div></section>
  <section class="card glass"><h3>Bezpieczeństwo kluczy</h3>
    <div class="row spread"><div><b class="small">PIN do kluczy API</b><p class="hint">${pin.enabled() ? (pin.isUnlocked() ? 'Włączony · odblokowany' : 'Włączony · zablokowany') : 'Wyłączony – klucze zapisane bez szyfrowania'}</p></div>
      <button class="switch ${pin.enabled() ? 'on' : ''}" data-act="pin-toggle" aria-label="PIN"><i></i></button></div>
    ${pin.enabled() && pin.isUnlocked() ? `<button class="chip" data-act="pin-lock">${icon('lock', 14)} Zablokuj teraz</button>` : ''}</section>
  <section class="card glass"><h3>Instrukcja systemowa (domyślna)</h3>
    <textarea id="sys" rows="4" aria-label="Instrukcja systemowa">${esc(s.system)}</textarea>
    <div class="row"><button class="chip ghost" data-act="sys-reset">${icon('rotate-ccw', 14)} Przywróć domyślną</button></div></section>
  <section class="card glass row spread"><div><h3>Enter wysyła wiadomość</h3><p class="hint">Wyłączone: Enter = nowa linia</p></div>
    <button class="switch ${s.enter ? 'on' : ''}" data-act="enter-toggle" aria-label="Enter wysyła"><i></i></button></section>
  <section class="card glass"><h3>Kolor akcentu</h3>
    <div class="swatches">${Object.entries(ACCENTS).map(([k, [a, b]]) => `<button class="sw ${k === s.accent ? 'on' : ''}" data-act="accent" data-k="${k}" style="--x:${a};--y:${b}" aria-label="Akcent ${k}"></button>`).join('')}</div></section>
  <section class="card glass"><h3>Efekty wizualne</h3>
    <div class="seg three">${[['auto', 'Auto'], ['full', 'Pełne'], ['lite', 'Oszczędne']].map(([k, l]) => `<button class="${s.perf === k ? 'on' : ''}" data-act="perf" data-k="${k}">${l}</button>`).join('')}</div>
    <p class="hint">Oszczędne = bez rozmycia i animacji tła, płynniej na słabszych telefonach.${s.perf === 'auto' ? ` Teraz: ${isLowEnd() ? 'oszczędne' : 'pełne'}.` : ''}</p></section>
  <section class="card glass"><h3>Twoje imię</h3><input id="nm" value="${esc(s.name)}" placeholder="Pojawi się w powitaniu" aria-label="Imię" /></section>
  <section class="card glass"><h3>Gdzie wysyłać pytania ze skrótów i promptów</h3>
    <div class="seg three">${[['app', 'Czat w aplikacji'], ['grok', 'grok.com'], ['x', 'Grok na X']].map(([k, l]) => `<button class="${s.target === k ? 'on' : ''}" data-act="target" data-k="${k}">${l}</button>`).join('')}</div>
    <p class="hint">grok.com i X otwierają zwykły link – jeśli masz aplikację Grok, telefon może otworzyć ją zamiast przeglądarki.</p></section>
  <section class="card glass row spread"><div><h3>Wibracje</h3><p class="hint">Delikatne potwierdzenia dotyku</p></div>
    <button class="switch ${s.haptics ? 'on' : ''}" data-act="haptics" aria-label="Wibracje"><i></i></button></section>
  <section class="card glass"><h3>Dane</h3><p class="hint">Wszystko jest zapisane tylko na tym telefonie (localStorage / IndexedDB). Kopia zapasowa nie zawiera kluczy API.</p>
    <div class="row"><button class="chip" data-act="export">${icon('download', 14)} Eksport</button><button class="chip" data-act="import">${icon('upload', 14)} Import</button><button class="chip danger" data-act="reset">${icon('trash-2', 14)} Resetuj</button></div>
    <input type="file" id="imp" accept="application/json" hidden /></section>
  <section class="card glass about"><h3>O aplikacji</h3>
    <p class="hint">Grok Companion v2.0 · licencja MIT. Niezależny projekt – nie jest oficjalną aplikacją xAI. Zbudowano z Vite, vite-plugin-pwa, Workbox, marked, DOMPurify i ikon Feather.</p>
    <a class="link" href="https://github.com/ziutek92-jpg/grok-companion" target="_blank" rel="noopener">Kod źródłowy na GitHubie</a>
    <p class="hint">Wersja: <b>${esc(APP_VERSION)}</b></p>
    <div class="row"><button class="chip" data-act="check-update">${icon('refresh-cw', 14)} Sprawdź aktualizację</button></div></section>`;
}
function mount(q) {
  $('#nm').oninput = (e) => settings.set({ name: e.target.value });
  $('#sys').oninput = (e) => settings.set({ system: e.target.value });
  $('#imp').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { importAll(await f.text()); applyAccent(); toast('Zaimportowano'); rerender(); } catch (err) { toast(err.message); }
  };
  if (q.get('add') === '1') { history.replaceState(null, '', location.pathname + '#/settings'); providerSheet(null, () => { location.hash = '#/'; }); }
}

async function ensureUnlocked() { return !pin.enabled() || pin.isUnlocked() || askPin('unlock'); }
export default {
  render, mount,
  actions: {
    async 'bot-save'() {
      if (!(await ensureUnlocked())) return;
      try {
        const url = $('#bot-url').value.trim(), proxy = $('#bot-proxy').value.trim(), raw = $('#bot-sec').value.trim();
        const patch = { url: url || DEFAULT_BOT_URL, proxy };
        if (raw) patch.secret = await packKey(raw);
        bot.set(patch); toast('Zapisano ustawienia mostu'); rerender();
      } catch (e) { toast(e.message === 'LOCKED' ? 'Najpierw odblokuj PIN' : e.message); }
    },
    'bot-eye'() { const i = $('#bot-sec'); if (i) i.type = i.type === 'password' ? 'text' : 'password'; },
    async 'bot-test'() {
      if (!(await ensureUnlocked())) return;
      const st = $('#bot-stat'); const say = (t, ok) => { if (st) { st.textContent = t; st.className = 'hint ' + (ok === true ? 'ok' : ok === false ? 'bad' : ''); } };
      try {
        const raw = $('#bot-sec')?.value.trim();
        if (raw) bot.set({ url: $('#bot-url').value.trim() || DEFAULT_BOT_URL, proxy: $('#bot-proxy').value.trim(), secret: await packKey(raw) });
        else { bot.set({ url: $('#bot-url').value.trim() || DEFAULT_BOT_URL, proxy: $('#bot-proxy').value.trim() }); }
        if (!bot.ready()) return say('Najpierw wklej i zapisz sekret.', false);
        say('Wysyłam test…');
        await sendToBot({ text: 'TEST z ustawień Grok Companion – sprawdzenie mostu, zignoruj jeśli powtórka.' }, { test: true });
        say('Most przyjął test. Odpowiedź pojawi się w czacie Grok Bota, nie tutaj.', true);
      } catch (e) { say(e.message === 'LOCKED' ? 'Najpierw odblokuj PIN' : e.message, false); }
    },
    'prov-add': async () => { if (await ensureUnlocked()) providerSheet(); },
    'prov-edit': async (el) => { if (await ensureUnlocked()) providerSheet(providers.get(el.dataset.id)); },
    'prov-use'(el) { providers.setActive(el.dataset.id); toast('Aktywny: ' + providers.get(el.dataset.id).name); rerender(); },
    async 'pin-toggle'() {
      if (!pin.enabled()) { if (await askPin('set')) toast('Klucze zaszyfrowane PIN-em'); }
      else { if (!(await ensureUnlocked())) return; if (confirm('Wyłączyć PIN? Klucze zostaną zapisane bez szyfrowania.')) { await pin.disable(); toast('PIN wyłączony'); } }
      rerender();
    },
    'pin-lock'() { pin.lock(); toast('Zablokowano'); rerender(); },
    async 'check-update'() {
      try {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (!reg) return toast('Aktualizacje działają po zainstalowaniu aplikacji');
        toast('Sprawdzam…'); await reg.update();
        setTimeout(() => toast(reg.installing || reg.waiting ? 'Pobieram nową wersję…' : 'Masz najnowszą wersję'), 1200);
      } catch { toast('Nie udało się sprawdzić'); }
    },
    'sys-reset'() { settings.set({ system: DEFAULT_SYSTEM }); rerender(); },
    'enter-toggle'() { settings.set({ enter: !settings.get().enter }); rerender(); },
    accent(el) { settings.set({ accent: el.dataset.k }); applyAccent(); rerender(); },
    perf(el) { settings.set({ perf: el.dataset.k }); applyPerf(); rerender(); },
    target(el) { settings.set({ target: el.dataset.k }); rerender(); },
    haptics() { settings.set({ haptics: !settings.get().haptics }); rerender(); },
    async export() {
      const blob = new Blob([exportAll(await listInbox(), await listChats())], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'grok-companion-kopia.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    import: () => $('#imp').click(),
    async reset() {
      if (!confirm('Usunąć wszystkie dane aplikacji z tego telefonu (w tym klucze API i rozmowy)?')) return;
      resetAll(); pin.lock(); await clearInbox(); await clearChats(); applyAccent(); applyPerf(); rerender(); toast('Zresetowano');
    }
  }
};
