// OPCJONALNY mini-proxy (Cloudflare Worker) – potrzebny TYLKO dla dostawców, którzy blokują zapytania
// z przeglądarki (CORS). api.x.ai obsługuje CORS, więc dla xAI NIE jest potrzebny.
//
// Wdrożenie (na Twoim koncie Cloudflare):  npx wrangler deploy proxy/cloudflare-worker.js --name gc-proxy
// Ustaw zmienne: UPSTREAM (np. https://api.example.com/v1) i ALLOWED_ORIGIN (https://ziutek92-jpg.github.io).
// W aplikacji jako „Adres API” wpisz: https://gc-proxy.<twoja-subdomena>.workers.dev
// Klucz API nadal wysyła aplikacja (nagłówek Authorization) – proxy go nie zapisuje.
export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = env.ALLOWED_ORIGIN || 'https://ziutek92-jpg.github.io';
    const cors = { 'Access-Control-Allow-Origin': allowed, 'Access-Control-Allow-Headers': 'authorization, content-type, accept', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', Vary: 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (origin !== allowed) return new Response('Forbidden', { status: 403 });
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/+/, '');
    if (!/^(chat\/completions|models)$/.test(path)) return new Response('Not found', { status: 404 });
    const up = await fetch(env.UPSTREAM.replace(/\/+$/, '') + '/' + path, {
      method: req.method,
      headers: { 'Content-Type': 'application/json', Accept: req.headers.get('Accept') || '*/*', Authorization: req.headers.get('Authorization') || '' },
      body: req.method === 'POST' ? req.body : undefined
    });
    const h = new Headers(up.headers); for (const [k, v] of Object.entries(cors)) h.set(k, v);
    return new Response(up.body, { status: up.status, headers: h });
  }
};
