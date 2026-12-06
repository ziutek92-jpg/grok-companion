# ⚡ Grok Companion

**Towarzysz Groka na Twoim telefonie** – piękna, szybka aplikacja PWA (instalowana prosto z przeglądarki), która ułatwia codzienną pracę z Grokiem / Grok Botem: skróty, biblioteka promptów, dyktowanie po polsku i skrzynka na treści udostępniane z innych aplikacji.

🔗 **Na żywo:** https://ziutek92-jpg.github.io/grok-companion/

> Niezależny projekt społecznościowy – **nie jest** oficjalną aplikacją xAI. Nie ma backendu, kont ani kluczy API: wszystkie dane zostają na Twoim telefonie.

| Start | Prompty | Dyktuj | Skrzynka |
|:--:|:--:|:--:|:--:|
| ![Start](docs/screens/01-start.png) | ![Prompty](docs/screens/02-prompty.png) | ![Dyktuj](docs/screens/03-dyktuj.png) | ![Skrzynka](docs/screens/04-skrzynka.png) |

| Ustawienia | Inny akcent | Dół ekranu startowego | Edycja skrótów |
|:--:|:--:|:--:|:--:|
| ![Ustawienia](docs/screens/05-ustawienia.png) | ![Akcent](docs/screens/06-akcent-ocean.png) | ![Start dół](docs/screens/07-start-dol.png) | ![Skróty](docs/screens/08-edycja-skrotow.png) |

## Funkcje

- 🏠 **Pulpit** z dużymi kafelkami-skrótami (Grok, Grok na X, Imagine, X). Kafelek **„Mój Grok Bot”** możesz ustawić na własny link, a skróty dodawać i usuwać.
- ⚡ **Szybkie pytanie**: wpisz pytanie → otwiera się Grok z gotowym zapytaniem (`grok.com/?q=…` albo `x.com/i/grok?text=…`). Tekst zawsze trafia też do schowka, na wypadek gdyby link nie wstawił go sam (bardzo długie prompty są tylko kopiowane).
- 🔖 **Biblioteka promptów**: kategorie, wyszukiwarka, ulubione ⭐, kopiowanie, edycja, własne prompty (8 gotowych po polsku na start).
- 🎙️ **Dyktowanie po polsku** (Web Speech API, `pl-PL`) w kompozytorze: dyktuj, popraw, wstaw prompt, wyślij do Groka, skopiuj albo zapisz jako prompt.
- 📥 **Skrzynka**: na Androidzie (Chrome, po instalacji) pojawia się w menu **Udostępnij** – możesz przesłać tekst, link lub obraz z dowolnej aplikacji. Zawsze możesz też użyć „Wklej ze schowka”.
- 📴 **Offline**: Service Worker + precache – aplikacja działa bez internetu (samo otwieranie Groka oczywiście wymaga sieci).
- 🎨 **Wygląd**: ciemny motyw glassmorphism, animowane gradienty, 6 kolorów akcentu, wibracje przy dotyku, skróty na ikonie aplikacji (Dyktuj, Prompty, Skrzynka).
- 💾 Eksport / import kopii zapasowej (JSON).

### Co działa, a co nie (szczerze)

- Aplikacja **nie loguje się** do Groka ani nie czyta Twoich rozmów – otwiera zwykłe linki. Czy otworzą się w aplikacji Grok czy w przeglądarce, zależy od telefonu.
- Dyktowanie wymaga przeglądarki z Web Speech API (Chrome/Android, Safari/iOS) i zgody na mikrofon; Chrome korzysta z usługi rozpoznawania mowy Google.
- **iOS** nie wspiera „Share Target” dla aplikacji webowych → tam używaj „Wklej ze schowka”.
- Odczyt schowka wymaga zgody przeglądarki.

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

Stos: Vanilla JS + [Vite](https://github.com/vitejs/vite) + [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) (Workbox) + ikony [Feather](https://github.com/feathericons/feather).

## Użyte projekty open source (wszystkie MIT)

Licencje sprawdzone w repozytoriach przed użyciem – szczegóły w [THIRD_PARTY.md](THIRD_PARTY.md).

- [feathericons/feather](https://github.com/feathericons/feather) – ikony
- [vitejs/vite](https://github.com/vitejs/vite) – build
- [vite-pwa/vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) – manifest i Service Worker
- [GoogleChrome/workbox](https://github.com/GoogleChrome/workbox) – precache/routing

Rozważono też Lucide, ale jego licencja to ISC (tylko część ikon jest na MIT), więc dla zgodności z założeniem „MIT” użyto Feather.

## Licencja

[MIT](LICENSE) © 2026 Ziutek Diude
