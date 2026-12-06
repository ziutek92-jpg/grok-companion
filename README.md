# ⚡ Grok Companion

**Czat z Grokiem prosto w aplikacji na telefonie** – piękna, szybka aplikacja PWA (instalowana z przeglądarki). Piszesz albo dyktujesz, a odpowiedź modelu Grok spływa na żywo – bez otwierania Groka. Do tego skróty, biblioteka promptów, dyktowanie po polsku i skrzynka na treści udostępniane z innych aplikacji.

🔗 **Na żywo:** https://ziutek92-jpg.github.io/grok-companion/

> Niezależny projekt społecznościowy – **nie jest** oficjalną aplikacją xAI. Czat rozmawia z **modelami Grok przez API xAI** (Twoim prywatnym kluczem, płatność wg zużycia u xAI) – **nie** z asystentem Grok Bot. Aplikacja nie ma własnego serwera: dane i klucz zostają na telefonie.

| Czat | Odpowiedź (Markdown) | Połącz klucz | Ustawienia |
|:--:|:--:|:--:|:--:|
| ![Czat](docs/screens-v2/04-czat-strumieniowanie.png) | ![Odpowiedź](docs/screens-v2/06-czat-odpowiedz-dol.png) | ![Klucz](docs/screens-v2/02-polacz-klucz.png) | ![Ustawienia](docs/screens-v2/10-ustawienia.png) |

| Historia rozmów | Model i instrukcja | Skróty | Prompty |
|:--:|:--:|:--:|:--:|
| ![Historia](docs/screens-v2/07-historia.png) | ![Model](docs/screens-v2/08-model-instrukcja.png) | ![Skróty](docs/screens-v2/12-skroty.png) | ![Prompty](docs/screens-v2/11-prompty.png) |

## Szybki start czatu (2 minuty)

1. Wejdź na **[console.x.ai](https://console.x.ai)**, zaloguj się, doładuj konto i utwórz **klucz API** (zaczyna się od `xai-`). Warto od razu ustawić limit wydatków.
2. Otwórz aplikację → **Połącz klucz API** → wklej klucz → **Testuj** → **Zapisz**.
3. Pisz albo dyktuj 🎙️. Domyślny model: `grok-4.7` (można zmienić na `grok-4.3`, `grok-4.20-0309-non-reasoning` itd. albo pobrać listę przyciskiem ⟳).

⚠️ **Klucz API** jest zapisany tylko w pamięci przeglądarki na tym telefonie i wysyłany wyłącznie bezpośrednio do dostawcy (`https://api.x.ai/v1`). Nie trafia do repozytorium ani na żaden serwer aplikacji. Każdy z dostępem do odblokowanego telefonu mógłby go jednak odczytać – dlatego możesz włączyć **PIN** (szyfrowanie AES-GCM, klucz z PBKDF2/250 000 iteracji, WebCrypto). Kopia zapasowa (eksport) nigdy nie zawiera kluczy.

## Most do Grok Bota

Grok Bot nie ma publicznego API czatu. Aplikacja może jednak **wysłać tekst do Twojej rutyny** (webhook). **Odpowiedź pojawia się w czacie Grok Bota** (z powiadomieniem), nie w aplikacji.

1. W Grok Bocie otwórz panel rutyny z wyzwalaczem webhook i skopiuj **adres** oraz **sekret**.
2. W aplikacji: Ustawienia → **Grok Bot (most)** – adres jest już wstawiony, wklej sekret, zapisz.
3. **Ważne:** webhook (`api2.cursor.sh`) **blokuje wywołania z przeglądarki (brak CORS)**. Żeby most działał na telefonie, wdróż [`proxy/cloudflare-worker.js`](proxy/cloudflare-worker.js) na swoim koncie Cloudflare i wklej adres Workera w pole „Proxy”.

W czacie przełącznik **Czat API / Grok Bot** wybiera, dokąd idzie wiadomość. Ten sam przycisk jest w Dyktuj, w skrzynce i przy każdej wiadomości.

## Funkcje


- 💬 **Czat (pierwsza zakładka)**: odpowiedzi strumieniowane na żywo, Markdown (tabele, listy, kod z przyciskiem „Kopiuj”), podgląd „procesu myślenia” modeli rozumujących, **Stop** i **Wygeneruj ponownie**, edycja i ponowne wysłanie wiadomości, kopiowanie, wiele rozmów z historią, instrukcja systemowa (domyślna i per rozmowa), wstawianie zapisanych promptów, dyktowanie do pola wiadomości, **zdjęcia** dla modeli z obsługą obrazów (np. grok-4.7; zdjęcie jest zmniejszane na telefonie przed wysłaniem).
- 🔌 **Wielu dostawców** (wszystko zgodne z OpenAI `/chat/completions`): xAI (Grok), OpenAI, OpenRouter, Groq, Mistral albo **własny adres** (np. lokalny serwer lub proxy). Przełączanie dostawcy i modelu w każdej rozmowie.
- 🏠 **Skróty** do Groka, Grok na X, Imagine, X, konsoli xAI i Twojego Grok Bota (własny link).
- 🔖 **Biblioteka promptów**: kategorie, wyszukiwarka, ulubione ⭐ (8 gotowych po polsku).
- 🎙️ **Dyktowanie po polsku** (Web Speech API) w czacie i w kompozytorze dłuższych tekstów.
- 📥 **Skrzynka**: na Androidzie aplikacja pojawia się w menu **Udostępnij** – tekst, link lub obraz trafia tutaj i jednym dotknięciem do czatu.
- 📴 **Offline** (Service Worker), **instalacja** jak zwykła aplikacja, skróty na ikonie (Nowy czat, Dyktuj, Prompty, Skrzynka).
- 🎨 Glassmorphism, 6 akcentów, tryb **Oszczędny** (automatycznie na słabszych telefonach: bez rozmycia i animacji tła).

### Co działa, a co nie (szczerze)

- Czat = **API xAI** (modele Grok), nie aplikacja Grok ani Grok Bot – nie widzi Twoich rozmów z grok.com, nie ma ich pamięci ani wyszukiwania w sieci/X (API ma takie narzędzia osobno – na razie nieużywane).
- `api.x.ai` **pozwala na zapytania z przeglądarki (CORS: `Access-Control-Allow-Origin: *`)** – sprawdzone; proxy nie jest potrzebne. Dla dostawców bez CORS jest opcjonalny mini-proxy: [`proxy/cloudflare-worker.js`](proxy/cloudflare-worker.js) (nie jest nigdzie wdrożony – wdrażasz sam, jeśli chcesz).
- Chat Completions to w dokumentacji xAI endpoint oznaczony jako „legacy” (nowszy jest Responses API), ale działa i jest standardem zgodnym z innymi dostawcami – dlatego go używamy.
- Dyktowanie wymaga przeglądarki z Web Speech API (Chrome/Android, Safari/iOS). iOS nie wspiera „Udostępnij do aplikacji webowej” – tam użyj „Wklej ze schowka”.

## Instalacja na telefonie

- **Android (Chrome):** otwórz link powyżej → menu ⋮ → **Zainstaluj aplikację** (lub przycisk „Instaluj” na ekranie startowym).
- **iPhone (Safari):** Udostępnij → **Dodaj do ekranu początkowego**.

## Rozwój

```bash
npm install
npm run dev       # serwer deweloperski
npm run build     # statyczny build do dist/
npm run preview
```

Wdrożenie na GitHub Pages robi workflow `.github/workflows/deploy.yml` (push do `main`). Ścieżka bazowa: `/grok-companion/` (zmienna `BASE_PATH`).

Stos: Vanilla JS + [Vite](https://github.com/vitejs/vite) + [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) (Workbox) + [marked](https://github.com/markedjs/marked) + [DOMPurify](https://github.com/cure53/DOMPurify) + ikony [Feather](https://github.com/feathericons/feather).

Architektura: każdy ekran to osobny, leniwie ładowany moduł (`src/screens/*.js`), Markdown (marked + DOMPurify) dociągany dopiero przy pierwszej odpowiedzi, Service Worker rejestrowany po załadowaniu strony, tło z gradientów radialnych zamiast kosztownego `filter: blur`. Klient API: `src/llm.js` (SSE), dostawcy i szyfrowanie kluczy: `src/providers.js`.

## Użyte projekty open source

Licencje sprawdzone w repozytoriach przed użyciem – szczegóły w [THIRD_PARTY.md](THIRD_PARTY.md).

- [markedjs/marked](https://github.com/markedjs/marked) – Markdown (MIT)
- [cure53/DOMPurify](https://github.com/cure53/DOMPurify) – sanityzacja HTML (MPL-2.0 lub Apache-2.0)

- [feathericons/feather](https://github.com/feathericons/feather) – ikony (MIT)
- [vitejs/vite](https://github.com/vitejs/vite) – build (MIT)
- [vite-pwa/vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) – manifest i Service Worker (MIT)
- [GoogleChrome/workbox](https://github.com/GoogleChrome/workbox) – precache/routing (MIT)

Rozważone i pominięte: Lucide (ISC), highlight.js / shiki (rozmiar), idb-keyval (zbędne).

## Licencja

[MIT](LICENSE) © 2026 Ziutek Diude


## Odpowiedzi Grok Bota w aplikacji

Worker (`proxy/cloudflare-worker.js`) ma skrzynkę odpowiedzi w KV (`GC_INBOX`, wiązanie w `wrangler.toml`):

- `POST /reply` – nagłówek `Authorization: Bearer <REPLY_TOKEN>` (sekret Workera), JSON `{inbox, id, text, ts?}`.
- `GET /inbox/<inbox>?since=<ts>` – lista odpowiedzi nowszych niż `since` (identyfikator skrzynki to nieodgadywalny „capability”).

Aplikacja do każdej wiadomości dla bota dodaje `inbox`, `id`, `sent_at` i `reply_url`, a odpowiedzi odbiera cyklicznym odpytywaniem.
