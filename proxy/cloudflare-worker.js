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
