import { uid } from './idb.js';

const K = { settings: 'gc.settings', tiles: 'gc.tiles', prompts: 'gc.prompts', draft: 'gc.draft', seeded: 'gc.seeded.v1' };

export const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
export const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export const ACCENTS = {
  fiolet: ['#8b5cf6', '#ec4899'],
  ocean: ['#22d3ee', '#6366f1'],
  limonka: ['#a3e635', '#14b8a6'],
  zachod: ['#fb923c', '#f43f5e'],
  rubin: ['#f43f5e', '#a855f7'],
  mono: ['#e5e7eb', '#9ca3af']
};

export const DEFAULT_SYSTEM = 'Jesteś pomocnym asystentem. Odpowiadaj po polsku, zwięźle i konkretnie, używając Markdown, gdy poprawia to czytelność.';
export const DEFAULT_SETTINGS = { accent: 'fiolet', target: 'app', dest: 'api', haptics: true, name: '', perf: 'auto', system: DEFAULT_SYSTEM, enter: false };
export const settings = {
  get: () => ({ ...DEFAULT_SETTINGS, ...read(K.settings, {}) }),
  set: (patch) => write(K.settings, { ...settings.get(), ...patch })
};

const DEFAULT_TILES = [
  { id: 't-grok', label: 'Grok', sub: 'grok.com', url: 'https://grok.com', icon: 'zap', hue: 0 },
  { id: 't-grokx', label: 'Grok na X', sub: 'x.com/i/grok', url: 'https://x.com/i/grok', icon: 'message-circle', hue: 1 },
  { id: 't-imagine', label: 'Imagine', sub: 'obrazy i wideo', url: 'https://grok.com/imagine', icon: 'image', hue: 2 },
  { id: 't-x', label: 'X', sub: 'x.com', url: 'https://x.com', icon: 'globe', hue: 3 },
  { id: 't-bot', label: 'Mój Grok Bot', sub: 'ustaw własny link', url: '', icon: 'cpu', hue: 4 },
  { id: 't-console', label: 'Konsola xAI', sub: 'klucze API, koszty', url: 'https://console.x.ai', icon: 'key', hue: 5 }
];
export const tiles = {
  get: () => read(K.tiles, DEFAULT_TILES),
  set: (v) => write(K.tiles, v)
};

const SEED = [
  ['Streść po polsku', 'Streszczenia', 'Streść poniższy tekst po polsku w 5 punktach i dodaj jedno zdanie podsumowania:\n\n', true],
  ['Wyjaśnij jak dziecku', 'Nauka', 'Wyjaśnij mi prostym językiem, jakbym miał 10 lat: ', false],
  ['Odpowiedz na wiadomość', 'Komunikacja', 'Napisz uprzejmą, krótką odpowiedź na tę wiadomość. Ton: rzeczowy i ciepły.\n\nWiadomość:\n', true],
  ['Poprawka tekstu', 'Pisanie', 'Popraw błędy, styl i interpunkcję w tym tekście. Zachowaj mój ton. Na końcu wypisz, co zmieniłeś:\n\n', false],
  ['Plan dnia', 'Organizacja', 'Pomóż mi zaplanować dzień. Oto moje zadania i ich priorytety:\n\n', false],
  ['Post na X', 'Pisanie', 'Zamień tę myśl w angażujący post na X (max 280 znaków), podaj 3 warianty:\n\n', false],
  ['Debugowanie kodu', 'Kod', 'Znajdź błąd w tym kodzie, wyjaśnij przyczynę i pokaż poprawioną wersję:\n\n```\n\n```', false],
  ['Tłumacz PL ⇄ EN', 'Nauka', 'Przetłumacz poniższy tekst (wykryj język i przetłumacz na przeciwny: PL↔EN), zachowując ton:\n\n', false]
];
export const prompts = {
  get() {
    if (!localStorage.getItem(K.seeded)) {
      write(K.prompts, SEED.map(([title, cat, text, fav]) => ({ id: uid(), title, cat, text, fav, uses: 0 })));
      localStorage.setItem(K.seeded, '1');
    }
    return read(K.prompts, []);
  },
  set: (v) => write(K.prompts, v)
};

export const draft = {
  get: () => localStorage.getItem(K.draft) || '',
  set: (v) => localStorage.setItem(K.draft, v)
};

/** Kopia zapasowa – bez kluczy API, sekretu mostu Grok Bota i obrazów. */
export function exportAll(inbox, chats) {
  return JSON.stringify({ app: 'grok-companion', v: 2, settings: settings.get(), tiles: tiles.get(), prompts: prompts.get(),
    inbox: inbox.filter((i) => i.kind !== 'image'),
    chats: chats.map((c) => ({ ...c, messages: c.messages.map(({ images, ...m }) => m) })) }, null, 2);
}
export function importAll(json) {
  const d = JSON.parse(json);
  if (d.app !== 'grok-companion') throw new Error('To nie jest kopia Grok Companion');
  if (d.settings) write(K.settings, d.settings);
  if (d.tiles) tiles.set(d.tiles);
  if (d.prompts) { prompts.set(d.prompts); localStorage.setItem(K.seeded, '1'); }
  return d;
}
export function resetAll() {
  Object.keys(localStorage).filter((k) => k.startsWith('gc.')).forEach((k) => localStorage.removeItem(k));
}
