// OPCJONALNY mini-proxy (Cloudflare Worker).
//
// Potrzebny w dwóch sytuacjach:
//  1) Dostawca AI blokuje zapytania z przeglądarki (CORS). api.x.ai CORS obsługuje – dla xAI NIE jest potrzebny.
//  2) Webhook rutyny Grok Bota (api2.cursor.sh) NIE zwraca Access-Control-Allow-Origin, więc przeglądarka
//     blokuje wywołanie z aplikacji. Wtedy ten Worker jest KONIECZNY, żeby most działał na telefonie.
//
// Wdrożenie (na Twoim koncie Cloudflare):
//   npx wrangler deploy proxy/cloudflare-worker.js --name gc-proxy
// Zmienne (wrangler secret / vars):
//   ALLOWED_ORIGIN = https://ziutek92-jpg.github.io
//   UPSTREAM       = opcjonalnie https://api.x.ai/v1  (tryb API)
//
// W aplikacji:
//   - Czat AI: jako „Adres API” możesz wpisać https://gc-proxy.<subdomena>.workers.dev
//   - Grok Bot (most): w polu „Proxy” wpisz https://gc-proxy.<subdomena>.workers.dev
//     (aplikacja wyśle nagłówek X-GC-Target z adresem webhooka i Authorization z sekretem).
// Sekret / klucz API nadal wysyła aplikacja – proxy go nie zapisuje.

const ALLOW_TARGET = [
  /^https:\/\/api2\.cursor\.sh\/automations\/webhook\/[0-9a-f-]+$/i,
  /^https:\/\/api\.x\.ai\/v1(?:\/chat\/completions|\/models)?$/i
];

const INBOX_RE = /^[A-Za-z0-9_-]{20,128}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
function safeEq(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = env.ALLOWED_ORIGIN || 'https://ziutek92-jpg.github.io';
    const cors = {
      'Access-Control-Allow-Origin': allowed,
      'Access-Control-Allow-Headers': 'authorization, content-type, accept, x-gc-target',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      Vary: 'Origin'
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    // --- Pliki do obejrzenia z linku (KV GC_INBOX, klucz file:<losowy id>, wygasają po 30 dniach) ---
    const pp = new URL(req.url).pathname;
    if (pp.startsWith('/plik/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
      const fid = pp.slice(6).split('/')[0];
      const nf = () => new Response('Nie ma takiego pliku albo link wygasł.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      if (!/^[A-Za-z0-9_-]{16,64}$/.test(fid)) return nf();
      const { value, metadata } = await env.GC_INBOX.getWithMetadata('file:' + fid, { type: 'arrayBuffer', cacheTtl: 3600 });
      if (!value) return nf();
      const total = value.byteLength;
      const base = { 'Content-Type': metadata?.type || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600', 'Content-Disposition': "inline; filename*=UTF-8''" + encodeURIComponent(metadata?.name || 'plik'), 'X-Content-Type-Options': 'nosniff' };
      const m = /^bytes=(\d*)-(\d*)$/.exec((req.headers.get('Range') || '').trim());
      if (m && (m[1] || m[2])) {
        let start, end;
        if (m[1]) { start = +m[1]; end = m[2] ? Math.min(+m[2], total - 1) : total - 1; }
        else { start = Math.max(0, total - +m[2]); end = total - 1; }
        if (start > end || start >= total) return new Response(null, { status: 416, headers: { ...base, 'Content-Range': 'bytes */' + total } });
        return new Response(req.method === 'HEAD' ? null : value.slice(start, end + 1), { status: 206, headers: { ...base, 'Content-Range': 'bytes ' + start + '-' + end + '/' + total, 'Content-Length': String(end - start + 1) } });
      }
      return new Response(req.method === 'HEAD' ? null : value, { headers: { ...base, 'Content-Length': String(total) } });
    }
    if (origin && origin !== allowed) return new Response('Forbidden', { status: 403, headers: cors });

    const url0 = new URL(req.url);
    const p0 = url0.pathname;
    const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } });

    // --- Skrzynka odpowiedzi Grok Bota (KV GC_INBOX) ---
    if (p0 === '/reply') {
      if (req.method !== 'POST') return json({ error: 'method' }, 405);
      const auth = req.headers.get('Authorization') || '';
      const tok = env.REPLY_TOKEN || '';
      if (!tok || !safeEq(auth, 'Bearer ' + tok)) return json({ error: 'unauthorized' }, 401);
      let b;
      try { b = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
      const inbox = String(b.inbox || ''), id = String(b.id || ''), text = String(b.text ?? '');
      if (!INBOX_RE.test(inbox)) return json({ error: 'bad inbox' }, 400);
      if (!ID_RE.test(id)) return json({ error: 'bad id' }, 400);
      if (!text.trim()) return json({ error: 'empty text' }, 400);
      let ts = Number(b.ts);
      if (!Number.isFinite(ts) || ts <= 0) ts = Date.now();
      ts = Math.floor(ts);
      const key = 'inbox:' + inbox + ':' + String(ts).padStart(13, '0') + '-' + id;
      await env.GC_INBOX.put(key, JSON.stringify({ id, text: text.slice(0, 50000), ts }), { expirationTtl: 7 * 24 * 3600 });
      // „head” = najnowszy ts w skrzynce; GET sprawdza go tanim odczytem zamiast list() (limit list na darmowym planie).
      const hk = 'head:' + inbox;
      const cur = Number(await env.GC_INBOX.get(hk)) || 0;
      if (ts > cur) await env.GC_INBOX.put(hk, String(ts), { expirationTtl: 7 * 24 * 3600 });
      return json({ ok: true, key: key.slice(-40), ts });
    }
    if (p0 === '/firma') {
      const STATES = ['ok', 'busy', 'attention', 'idle'];
      const clip = (v, n) => String(v ?? '').slice(0, n);
      if (req.method === 'GET') {
        const inbox = url0.searchParams.get('inbox') || '';
        if (!INBOX_RE.test(inbox) || !(await env.GC_INBOX.get('head:' + inbox))) return json({ error: 'forbidden' }, 403);
        const raw = await env.GC_INBOX.get('firma:state');
        return new Response(raw || JSON.stringify({ updated: 0, departments: [] }), { headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
      }
      if (req.method !== 'POST') return json({ error: 'method' }, 405);
      const auth = req.headers.get('Authorization') || '';
      if (!env.REPLY_TOKEN || !safeEq(auth, 'Bearer ' + env.REPLY_TOKEN)) return json({ error: 'unauthorized' }, 401);
      let b;
      try { b = await req.json(); } catch { return json({ error: 'bad json' }, 400); }
      const now = Date.now();
      const clean = (d, prev = {}) => {
        const o = { ...prev };
        if (d.name !== undefined) o.name = clip(d.name, 60);
        if (d.emoji !== undefined) o.emoji = clip(d.emoji, 8);
        if (d.role !== undefined) o.role = clip(d.role, 120);
        if (d.status !== undefined) o.status = clip(d.status, 300);
        if (d.state !== undefined && STATES.includes(d.state)) o.state = d.state;
        if (Array.isArray(d.items)) o.items = d.items.slice(0, 8).map((x) => clip(x, 140));
        o.id = clip(d.id || prev.id, 40);
        o.updated = Number(d.updated) > 0 ? Math.floor(Number(d.updated)) : now;
        return o;
      };
      let st;
      try { st = JSON.parse((await env.GC_INBOX.get('firma:state')) || 'null'); } catch { st = null; }
      if (!st || !Array.isArray(st.departments)) st = { updated: 0, departments: [] };
      const hasExtra = b.profile !== undefined || b.routines !== undefined;
      // Profil Ziutka: lista krótkich par etykieta/wartość (bez haseł, kart, adresów).
      if (b.profile !== undefined) {
        const rows = Array.isArray(b.profile?.rows) ? b.profile.rows : [];
        st.profile = { rows: rows.slice(0, 30).map((r) => ({ k: clip(r?.k, 40), v: clip(r?.v, 200), g: clip(r?.g, 30) })).filter((r) => r.k), updated: now };
      }
      // Rutyny wszystkich botów: nazwa, bot, stan, harmonogram, ostatnie uruchomienie, etap.
      if (b.routines !== undefined) {
        const rs = Array.isArray(b.routines?.items) ? b.routines.items : [];
        st.routines = { items: rs.slice(0, 40).map((r) => ({
          id: clip(r?.id, 60), name: clip(r?.name, 100), bot: clip(r?.bot, 60), state: r?.state === 'paused' ? 'paused' : 'enabled',
          trigger: clip(r?.trigger, 160), cron: clip(r?.cron, 80), last: clip(r?.last, 20), lastAt: Number(r?.lastAt) > 0 ? Math.floor(Number(r.lastAt)) : 0,
          stage: clip(r?.stage, 200), next: Number(r?.next) > 0 ? Math.floor(Number(r.next)) : 0
        })).filter((r) => r.name), updated: now };
      }
      if (Array.isArray(b.departments)) {
        if (b.departments.some((d) => !d || !ID_RE.test(String(d.id || '')))) return json({ error: 'bad department id' }, 400);
        const old = new Map(st.departments.map((d) => [d.id, d]));
        st.departments = b.departments.map((d) => clean(d, old.get(d.id) || { state: 'idle', items: [] }));
      } else if (b.department || !hasExtra) {
        const d = b.department || b;
        if (!d || !ID_RE.test(String(d.id || ''))) return json({ error: 'bad department id' }, 400);
        const i = st.departments.findIndex((x) => x.id === d.id);
        if (i >= 0) st.departments[i] = clean(d, st.departments[i]);
        else st.departments.push(clean(d, { state: 'idle', items: [], name: d.id }));
      }
      st.updated = now;
      await env.GC_INBOX.put('firma:state', JSON.stringify(st));
      return json({ ok: true, updated: now, departments: st.departments.length });
    }
    if (p0.startsWith('/inbox/')) {
      if (req.method !== 'GET') return json({ error: 'method' }, 405);
      const inbox = decodeURIComponent(p0.slice(7));
      if (!INBOX_RE.test(inbox)) return json({ error: 'bad inbox' }, 400);
      const since = Math.max(0, Math.floor(Number(url0.searchParams.get('since')) || 0));
      const head = Number(await env.GC_INBOX.get('head:' + inbox)) || 0;
      if (head <= since) return json({ replies: [], now: Date.now() });
      const prefix = 'inbox:' + inbox + ':';
      const list = await env.GC_INBOX.list({ prefix, limit: 200 });
      const keys = list.keys.filter((k) => Number(k.name.slice(prefix.length, prefix.length + 13)) > since).slice(0, 50);
      const vals = await Promise.all(keys.map((k) => env.GC_INBOX.get(k.name, { cacheTtl: 60 })));
      const replies = vals.map((v) => { try { return JSON.parse(v); } catch { return null; } }).filter(Boolean).sort((a, c) => a.ts - c.ts);
      return json({ replies, now: Date.now() });
    }

    const targetHdr = req.headers.get('X-GC-Target') || '';
    let dest = '';
    if (targetHdr) {
      if (!ALLOW_TARGET.some((re) => re.test(targetHdr.trim()))) {
        return new Response('Target not allowed', { status: 400, headers: cors });
      }
      dest = targetHdr.trim();
    } else {
      const url = new URL(req.url);
      const path = url.pathname.replace(/^\/+/, '');
      if (!/^(chat\/completions|models)$/.test(path)) return new Response('Not found', { status: 404, headers: cors });
      dest = (env.UPSTREAM || 'https://api.x.ai/v1').replace(/\/+$/, '') + '/' + path;
    }

    const up = await fetch(dest, {
      method: req.method,
      headers: {
        'Content-Type': req.headers.get('Content-Type') || 'application/json',
        Accept: req.headers.get('Accept') || '*/*',
        Authorization: req.headers.get('Authorization') || ''
      },
      body: req.method === 'POST' ? req.body : undefined
    });
    const h = new Headers(up.headers);
    for (const [k, v] of Object.entries(cors)) h.set(k, v);
    return new Response(up.body, { status: up.status, headers: h });
  }
};
