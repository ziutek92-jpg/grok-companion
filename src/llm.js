// Klient strumieniowy dla API zgodnych z OpenAI Chat Completions (xAI, OpenAI, OpenRouter, Groq, Mistral…).
const base = (u) => u.replace(/\/+$/, '');

function friendly(status, msg) {
  if (status === 401 || status === 403 || (status === 400 && /api key/i.test(msg))) return 'Nieprawidłowy lub nieaktywny klucz API (' + status + '). ' + msg;
  if (status === 404) return 'Nie znaleziono modelu lub adresu API (404). ' + msg;
  if (status === 429) return 'Limit zapytań lub brak środków na koncie (429). ' + msg;
  return `Błąd ${status}: ${msg}`;
}
async function failure(res) {
  let msg = res.statusText;
  try { const t = await res.text(); try { const j = JSON.parse(t); msg = j.error?.message || j.error || j.message || t; } catch { msg = t || msg; } } catch {}
  if (typeof msg !== 'string') msg = JSON.stringify(msg);
  return new Error(friendly(res.status, msg.slice(0, 300)));
}
function netError(e) {
  if (e.name === 'AbortError') return e;
  return new Error('Brak połączenia z API (sieć offline albo dostawca blokuje zapytania z przeglądarki – CORS). Szczegóły: ' + e.message);
}

/** Strumieniuje odpowiedź. Zwraca asynchroniczny iterator fragmentów { content, reasoning, usage }. */
export async function* streamChat({ baseUrl, key, model, messages, signal }) {
  let res;
  try {
    res = await fetch(base(baseUrl) + '/chat/completions', {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...(key ? { Authorization: 'Bearer ' + key } : {}) },
      body: JSON.stringify({ model, messages, stream: true })
    });
  } catch (e) { throw netError(e); }
  if (!res.ok) throw await failure(res);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('event-stream') || !res.body) { // dostawca zignorował stream – zwykła odpowiedź JSON
    const j = await res.json(); const m = j.choices?.[0]?.message || {};
    yield { content: m.content || '', reasoning: m.reasoning_content || '', usage: j.usage }; return;
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('data:')) continue;
        const d = line.slice(5).trim();
        if (d === '[DONE]') return;
        let j; try { j = JSON.parse(d); } catch { continue; }
        if (j.error) { const er = new Error(j.error.message || JSON.stringify(j.error)); er.api = true; throw er; }
        const delta = j.choices?.[0]?.delta || {};
        yield { content: delta.content || '', reasoning: delta.reasoning_content || delta.reasoning || '', usage: j.usage };
      }
    }
  } catch (e) { throw e.name === 'AbortError' || e.api ? e : netError(e); }
  finally { try { reader.releaseLock(); } catch {} }
}

export async function listModels({ baseUrl, key }) {
  let res;
  try { res = await fetch(base(baseUrl) + '/models', { headers: key ? { Authorization: 'Bearer ' + key } : {} }); }
  catch (e) { throw netError(e); }
  if (!res.ok) throw await failure(res);
  const j = await res.json();
  return (j.data || j.models || []).map((m) => m.id || m.name).filter(Boolean).sort();
}
