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
