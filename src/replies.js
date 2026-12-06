// Odbiór odpowiedzi Grok Bota: odpytywanie skrzynki w Workerze (GET /inbox/<id>) i wrzucanie ich do czatu.
import { read, write } from './store.js';
import { inboxId, pending, proxyBase, bot } from './bot.js';
import { deliverBotReply } from './screens/chat.js';

const KS = 'gc.bot.since';
const KSEEN = 'gc.bot.seen';
let busy = false, timer = null;

export async function pollReplies() {
  const px = proxyBase();
  if (busy || !px || !bot.ready() || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0;
  busy = true;
  let got = 0;
  try {
    const since = Math.max(0, (read(KS, 0) || 0) - 120000);
    const res = await fetch(`${px}/inbox/${encodeURIComponent(inboxId())}?since=${since}`, { cache: 'no-store' });
    if (!res.ok) return 0;
    const { replies = [] } = await res.json();
    const seen = new Set(read(KSEEN, []));
    for (const r of replies) {
      if (!r || !r.id || seen.has(r.id)) continue;
      seen.add(r.id);
      try { await deliverBotReply(r); got++; } catch { seen.delete(r.id); }
    }
    if (replies.length) write(KS, Math.max(read(KS, 0) || 0, ...replies.map((r) => r.ts || 0)));
    write(KSEEN, [...seen].slice(-300));
  } catch { /* offline / chwilowy błąd – spróbujemy za chwilę */ }
  finally { busy = false; }
  return got;
}

function schedule() {
  clearTimeout(timer);
  const hasP = pending.active().length > 0;
  const hidden = document.visibilityState !== 'visible';
  const delay = hasP ? (hidden ? 15000 : 4000) : (hidden ? 120000 : 30000);
  timer = setTimeout(async () => { await pollReplies(); schedule(); }, delay);
}
const kick = () => { pollReplies().finally(schedule); };

export function startReplies() {
  addEventListener('focus', kick);
  addEventListener('online', kick);
  addEventListener('gc:pending', () => { setTimeout(kick, 1500); });
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(); });
  setTimeout(kick, 1200);
}
