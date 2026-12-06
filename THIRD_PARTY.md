# Oprogramowanie firm trzecich / Third-party notices

Grok Companion jest objęty licencją MIT (patrz `LICENSE`). Korzysta z poniższych projektów open source (licencje zweryfikowane w repozytoriach GitHub / plikach LICENSE przed użyciem). Wszystkie są na MIT poza DOMPurify (MPL-2.0 / Apache-2.0 do wyboru).

| Projekt | Licencja | Użycie | Copyright |
|---|---|---|---|
| [feathericons/feather](https://github.com/feathericons/feather) (feather-icons 4.29.2) | MIT | ikony SVG skopiowane do `src/vendor/feather/` (z plikiem LICENSE) | © 2013-2023 Cole Bemis |
| [vitejs/vite](https://github.com/vitejs/vite) (v8.4.1) | MIT | narzędzie do budowania (dev dependency) | © 2019-present VoidZero Inc. and Vite contributors |
| [vite-pwa/vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) (v2.0.0) | MIT | generowanie manifestu i Service Workera (dev dependency) | © 2020-present Anthony Fu |
| [markedjs/marked](https://github.com/markedjs/marked) (v18.4.0) | MIT (+ nota BSD oryginalnego Markdown, J. Gruber) | renderowanie Markdown w czacie (ładowane leniwie) | © 2018+ MarkedJS, © 2011-2018 Christopher Jeffrey |
| [cure53/DOMPurify](https://github.com/cure53/DOMPurify) (v3.5.1) | **MPL-2.0 lub Apache-2.0** (do wyboru – nie MIT, ale w pełni zgodna z użyciem w projekcie MIT; używamy na warunkach Apache-2.0, bez modyfikacji) | bezpieczna sanityzacja HTML z odpowiedzi modelu | © Cure53 and other contributors |
| [GoogleChrome/workbox](https://github.com/GoogleChrome/workbox) (workbox-precaching / workbox-routing v7.4.1) | MIT | precache i routing w Service Workerze | © 2018 Google LLC |

## Rozważone i NIE dodane

- **highlight.js** (BSD-3-Clause) i **shiki** (MIT) – kolorowanie składni: duży rozmiar (shiki > 1 MB, hljs ~ 20–100 KB), a na telefonie zysk niewielki. Bloki kodu mają styl i przycisk „Kopiuj”.
- **idb-keyval** (Apache-2.0) – zbędne, aplikacja ma własny 40-liniowy wrapper IndexedDB.
- **Lucide** (ISC) – zostajemy przy Feather (MIT).

## Feather Icons – tekst licencji

    The MIT License (MIT)
    
    Copyright (c) 2013-2023 Cole Bemis
    
    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:
    
    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.
    
    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

Pełne teksty licencji pozostałych pakietów znajdują się w ich repozytoriach oraz w `node_modules/*/LICENSE` po instalacji.

Aplikacja jest niezależnym projektem społecznościowym i **nie jest** oficjalnym produktem xAI. „Grok" i „X" są znakami ich właścicieli.
