# Studie: Download-Größe des Themings mit adopted-style-sheets

Stand 13.12.2026. Gegenstand: Wie weit lässt sich die Download-Größe des Themings senken, wenn Komponenten-Styles einzeln,
nur für genutzte Komponenten oder erst bei Bedarf geladen werden? Messobjekt ist das Theme `FINK` aus
`@fink-ui/components` 0.1.16 (= `@public-ui/theme-default` 5.0.0-beta.7 plus Fink-Overrides), registriert über
adopted-style-sheets 1.2.0-rc.3. Alle Werte sind gemessen; Skripte und Rohdaten liegen in [`poc/`](./poc).
1 KB = 1.024 Byte. „gzip" = Stufe 9, „Brotli" = Qualität 11 (statisch vorkomprimiert), wenn nicht anders angegeben.

## Ergebnis

|                                                                      | Status quo (V0) |           Empfehlung Stufe 1 (V4I) |                    Stufe 2, Opt-in (V5) |
| -------------------------------------------------------------------- | --------------: | ---------------------------------: | --------------------------------------: |
| Theme-CSS je Seitenaufruf, gzip                                      |         51,5 KB |     17,1–18,1 KB (**−65 … −67 %**) |           5,4–18,1 KB (**−65 … −90 %**) |
| dasselbe, Brotli                                                     |         30,9 KB |         11,5–12,1 KB (−61 … −63 %) |               4,5–12,1 KB (−61 … −85 %) |
| Zeit bis alle Komponenten gestylt (Chromium, Slow-4G-Profil, HTTP/2) |      657–675 ms |           473–499 ms (−26 … −28 %) |                413–510 ms (−24 … −37 %) |
| Anfragen für das Theme                                               |               1 |                                  1 |                                       1 |
| geparstes CSS je Seite                                               |  162,8–652,8 KB |        43,0–297,1 KB (−54 … −74 %) |                                 wie V4I |
| App muss etwas konfigurieren                                         |            nein | nein (Font Awesome nur auf Wunsch) | ja (Komponentenliste oder Build-Plugin) |

Spannen über die fünf Nutzungsszenarien S1–S5 (siehe [Methode](#methode)).

**Empfehlung:** Kein Lazy-Laden je Komponente als Standard, sondern ein schlankes, gebündeltes Theme in drei Stufen:

1. **Stufe 1 – Fragment-Dedup + Icon-Pack-Opt-in im Theme-Build (V4I).** Gemeinsame Regeln der Komponenten-Sheets
   stehen nur einmal im Chunk; Font Awesome (18,8 KB gzip, von Fink nicht genutzt) wird Opt-in, Codicons werden auf
   die genutzten Glyphen reduziert. −65 … −67 % gzip für **jede** App, ohne Konfiguration. Läuft mit
   adopted-style-sheets 1.2 unverändert (Fragmente zur Laufzeit verkettet, gemessen gleich groß).
2. **Stufe 2 – adopted-style-sheets 1.3 mit Fragment-Listen, Lazy-Loader und `preloadThemeStyles`** (POC in diesem
   Branch). Gleiche Fragmente werden als ein gemeinsames `CSSStyleSheet` adoptiert (geparstes CSS −54 … −74 %), und
   der Loader dient als Sicherheitsnetz für Stufe 3.
3. **Stufe 3 – Build-Teilmenge als Opt-in (V5)** für Apps, die ihre Komponenten kennen, mit Lazy-Fallback für alles
   andere: bis −90 % (Informationsseite 5,4 statt 51,5 KB gzip).

Reines Lazy-Laden je Komponente (V2) oder je Fragment (V7) verliert die gemeinsame Kompression und erzeugt Anfrage-
Wasserfälle: Im Katalog-Szenario sind es +77 % bzw. +9 % Bytes gegenüber heute, und alle Lazy-Varianten bleiben im
Browser langsamer als das gebündelte V4I: Die reinen Lazy-Varianten V2, V7 und V7p brauchen mit HTTP/2 523–1.152 ms, V4I 473–499 ms.

Gewichtete Matrix (11 Kriterien, Abschnitt [Vergleichsmatrix](#gewichtete-vergleichsmatrix)): **V4I 4,05** vor V5 3,95,
V8 3,65, V3 3,60, Status quo 3,20; die Lazy-Varianten landen hinten (V7p 2,80, V2 2,50).

**SSR ohne Shadow DOM** (Abschnitt [SSR](#ssr-ohne-shadow-dom-ein-globales-theme-bundle)): Ein globales Bundle aus
Basis-CSS (KoliBri + Fink) und Theme, jede Komponente per `@scope` unter ihrem Tag-Namen gekapselt (Variante TS),
wiegt mit Stufe-1-Theme 534 KB minifiziert / **42,9 KB gzip** und stellt die Testseiten ohne JS identisch zur
hydrierten Seite dar: 10 KoliBri-Komponenten 0 von 97 Elementen abweichend; 18 Komponenten inklusive Fink-eigener
211 Elemente, abweichend nur `kol-tabs`, weil Stencils Light-DOM-SSR benannte Slots nicht umhängt (Markup, nicht CSS).
Voraussetzungen: Layer-Reihenfolge als erstes CSS im Dokument, ein eigenes Paket `@fink-ui/hydrate`, das HTML-Fragmente im Light DOM rendert (E2), Fink-Komponenten
in denselben Layern und im Theme-Paket `@fink-ui/theme-default` wie KoliBri-Komponenten (E1, E3). KoliBri bekommt
vorerst nur ein abwärtskompatibles Dependency-Update von adopted-style-sheets, keine Code- oder Feature-Änderung. Ausführbarer Plan: [UMSETZUNGSPLAN.md](./UMSETZUNGSPLAN.md).

## Ausgangslage

Gemessen am veröffentlichten Paket (`poc/extract-maps.mjs`):

| Messpunkt                                                                                                                                      | Wert                                                                                                              |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Theme-Chunk von Fink (`dist/esm/index-B1l0PcrK.js`), wird im Global Script vor jeder Komponente geladen                                        | 706,6 KB roh · **64,9 KB gzip** · 42,9 KB Brotli                                                                  |
| davon CSS-Strings (45 Variablen)                                                                                                               | 634,5 KB roh · 47,6 KB gzip                                                                                       |
| davon übriger Code (u. a. eine zweite, minifizierte Kopie von adopted-style-sheets aus theme-default, Bund-Logo-Tabellen, KoliBri-Texte de/en) | 59,3 KB roh · 15,5 KB gzip (separat komprimiert)                                                                  |
| Theme-Map, wie `register()` sie erhält                                                                                                         | 47 Schlüssel · 652,8 KB roh; als Modul serialisiert **51,5 KB gzip** · 30,9 KB Brotli                             |
| `GLOBAL` (wird in **jeden** Shadow Root adoptiert)                                                                                             | 127,2 KB roh · 25,5 KB gzip                                                                                       |
| davon Icon-Klassen Font Awesome 6.1.1 + Codicons                                                                                               | 121,6 KB roh (**96 %** von `GLOBAL`); Font Awesome allein 18,8 KB gzip, Codicons 4,6 KB gzip                      |
| Icon-Klassen, die Fink-Komponenten rendern                                                                                                     | 35 Codicons, kein Font Awesome; die Website nutzt 144 Codicons                                                    |
| Komponenten-Sheets (46 Schlüssel)                                                                                                              | 525,6 KB roh; identische Regeln stehen im Mittel in **2,46** Sheets                                               |
| größte Sheets                                                                                                                                  | `KOL-TABLE-STATEFUL`/`-STATELESS` je 50,4 KB roh, `KOL-INPUT-CHECKBOX` 40,4 KB, Combobox/Single-Select je 24,5 KB |

Warum sich Regeln wiederholen: KoliBri rendert Unterbausteine (Alert, Tooltip, Button, Eingabe-Container) als
funktionale Komponenten im **selben** Shadow Root. Das Theme muss ihre Styles deshalb in jedes Sheet der umgebenden
Komponente schreiben; `KOL-INPUT-TEXT`, `-EMAIL`, `-PASSWORD` … tragen dieselben ~17 KB. Im Gesamt-Chunk fängt die
Kompression das teilweise ab (Brotli mit 4-MB-Fenster fast ganz, gzip mit 32-KB-Fenster nur zum Teil); sobald man das
Theme in Einzelteile schneidet, fällt dieser Effekt weg: Die 46 Komponenten-Sheets einzeln gzip-komprimiert ergeben
63,5 KB, mehr als das ganze Theme.

Was adopted-style-sheets heute tut (`src/lib/register.ts`, `src/lib/style-sheet.ts`): `register()` legt das CSS aller
Schlüssel sofort als Strings ab. Erst wenn eine Komponente hydriert, baut `setThemeStyleAfterHydrated()` aus
`PROPERTIES`, `GLOBAL` und dem Tag-Sheet `CSSStyleSheet`-Objekte (geteilt über `CSS_SHEET_CACHE`) und adoptiert sie;
bis dahin ist die Komponente `visibility: hidden`. Das **Parsen** ist also bereits lazy, der **Download** nicht.
Wichtig für jede Aufteilung: KoliBri deklariert die Layer-Reihenfolge im Basis-CSS jeder Komponente
(`@layer kol-a11y, kol-global, kol-component, kol-theme-global, kol-theme-component, kol-forced-colors,
kol-theme-forced-colors;`, 49 Vorkommen im ESM-Build). Wie viele Theme-Sheets eine Regel tragen, ändert die
Layer-Reihenfolge deshalb nicht.

## Lösungsvarianten

| ID  | Variante                                                                                               | Wann geladen                    | Braucht neue Lib-API | Braucht App-Wissen |
| --- | ------------------------------------------------------------------------------------------------------ | ------------------------------- | -------------------- | ------------------ |
| V0  | Status quo: ganzes Theme in einem Chunk                                                                | vorab                           | nein                 | nein               |
| V1  | Build-Teilmenge: nur die Schlüssel der App                                                             | vorab                           | nein                 | ja                 |
| V2  | Lazy je Komponente: Kern (`GLOBAL`) + ein Chunk je Tag beim ersten Mounten                             | Laufzeit                        | ja (Loader)          | nein               |
| V3  | Icon-Split: `GLOBAL` ohne fremde Icon-Packs, sonst V0                                                  | vorab                           | nein                 | nein               |
| V4  | Fragment-Dedup: gemeinsame Regeln als gemeinsame Sheets, ganzes Theme                                  | vorab                           | nein¹                | nein               |
| V4I | V4 + Icon-Split                                                                                        | vorab                           | nein¹                | nein               |
| V5  | Build-Teilmenge + Dedup + Icon-Split                                                                   | vorab                           | nein¹                | ja                 |
| V6  | Lazy je Komponente + Icon-Split                                                                        | Laufzeit                        | ja                   | nein               |
| V7  | Lazy je Fragment + Icon-Split                                                                          | Laufzeit                        | ja                   | nein               |
| V7p | V7 mit `modulepreload` der Fragmente der Seite                                                         | Laufzeit, vorgezogen            | ja                   | Routen-Wissen      |
| V8  | Hybrid: Fragmente der Einstiegsseite gebündelt, Rest lazy je Komponente                                | gemischt                        | ja                   | Routen-Wissen      |
| V9  | Co-Location: Theme-Teil reist im Lazy-Chunk der Komponente mit, gemeinsame Fragmente als eigene Chunks | Laufzeit (mit Komponenten-Code) | ja                   | nein               |

¹ Mit adopted-style-sheets 1.2 werden die Fragmente im Theme-Modul zur Laufzeit verkettet (`S.f1 + S.f7`): gleiche
Download-Größe ([Nachmessung O1.7](#optimierungsrunde-1)), aber kein Dedup beim Parsen. Mit dem POC in diesem Branch
werden sie als Liste (`string[]`) registriert und als gemeinsame `CSSStyleSheet`-Objekte adoptiert.

**Wie Fragmente entstehen** (`poc/lib/fragments.mjs`): Alle Komponenten-Sheets werden in Top-Level-Regeln samt
Layer-Kette zerlegt. Eine Regel, die in mehreren Sheets identisch vorkommt, wandert in ein gemeinsames Fragment, wenn
die Reihenfolge das erlaubt: Steht Regel X in Komponente A vor Y, in B aber dahinter, bleibt X komponenteneigen
(524 Regeln betroffen). Fragmentgrenzen werden so gesetzt, dass jedes Fragment in jeder Komponente ein
zusammenhängender Block ist; Fragmente unter 1 KB werden zurück in die Komponente kopiert. `verify()` prüft je
Komponente, dass die Verkettung ihrer Sheets **exakt** die ursprüngliche Regelfolge ergibt (entfernt werden nur
frühere Duplikate innerhalb desselben Sheets, die die Kaskade nicht beeinflussen). Ergebnis: 46 Komponenten-Sheets
(525,6 KB) → 67 Sheets mit 285,2 KB (−46 %), davon 11 geteilte Fragmente, im Mittel 2,2 Sheets je Komponente
(höchstens 7), 0 Abweichungen.

**Laufzeit-POC** (`src/lib/theme-store.ts`, `src/lib/style-sheet.ts`, `tests/lazy-styles.test.ts`):

```ts
register(
	createTheme('fink', {
		GLOBAL: GLOBAL_CSS,
		'KOL-INPUT-TEXT': [FRAGMENT_INPUT, FRAGMENT_ALERT, OWN_INPUT_TEXT], // Fragment-Liste: gleiche Fragmente = ein CSSStyleSheet
		'KOL-TABLE-STATEFUL': () => import('./theme/kol-table-stateful.js'), // Lazy: geladen beim ersten Mounten
	}),
	defineCustomElements,
);
await preloadThemeStyles('fink', ['kol-table-stateful']); // z. B. beim Routenwechsel
```

- Ein Loader wird pro Theme und Tag höchstens einmal aufgerufen, auch bei parallel mountenden Komponenten.
- Die Komponente bleibt bis zum Eintreffen der Styles unsichtbar (vorhandener Mechanismus); scheitert der Loader, wird
  sie ohne Theme-CSS sichtbar statt dauerhaft versteckt (Test; im Browser-POC sichtbar geprüft).
- `getCssStyle()` liefert für Fragment-Listen weiter das verkettete CSS; bestehende Themes (Strings) laufen unverändert.
- Kosten in der Lib: +1.344 Byte roh, +435 Byte gzip (`dist/index.mjs` 10.822 → 12.166 Byte).

## Methode

**Nutzungsszenarien** (`poc/scenarios.mjs`):

| ID  | Szenario                                                                   | Komponenten der App / der Seite                                                             | Herkunft         |
| --- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------- |
| S1  | Informationsseite                                                          | 10 / 10 (Heading, Link, Link-Button, Button, Card, Alert, Nav, Skip-Nav, Breadcrumb, Badge) | Annahme          |
| S2  | Starter-App aus `npm create @fink-ui/app` (Vorlage react, `src/App.tsx`)   | 15 / 15                                                                                     | Code der Vorlage |
| S3  | Fachverfahren, Einstieg über eine Übersichtsseite                          | 34 / 9                                                                                      | Annahme          |
| S4  | Fachverfahren, Direkteinstieg auf die Formularseite                        | 34 / 14                                                                                     | Annahme          |
| S5  | Katalog/Doku mit allen Komponenten (Icon-Bedarf der Website: 144 Codicons) | 46 / 46                                                                                     | Website-Code     |

Fink-eigene Komponenten ohne eigenen Theme-Schlüssel sind auf ihre KoliBri-Bausteine abgebildet (z. B.
`fink-tag-input` → `KOL-INPUT-TEXT`).

**Bytes** (`poc/measure.mjs`): Jede Auslieferungseinheit wird als ES-Modul mit den CSS-Texten als String-Literalen
erzeugt und einzeln komprimiert; je Seitenaufruf (leerer Cache) und je Sitzung (alle Seiten der App besucht) summiert.
Die Lib selbst und die HTML-Seite zählen hier nicht mit.

**Browser** (`poc/browser/`): Chromium (Playwright), Netz gedrosselt auf das Lighthouse-Mobilprofil (150 ms RTT,
1,6 Mbit/s), Server liefert gzip aus, Cache aus, Median aus 3 Läufen je Seite, HTTP/2 (TLS, selbstsigniert) und
HTTP/1.1. Die Komponenten sind Platzhalter-Custom-Elements mit Shadow Root, die wie Stencil `hydrated` setzen und
`setThemeStyle()` aufrufen; die Lib ist adopted-style-sheets aus diesem Branch. Gemessen: Zeit ab Navigationsstart,
bis alle Elemente gestylt und sichtbar sind, übertragene Bytes (inkl. HTML, Lib und Header, in allen Varianten gleich
rund 7 KB), Anfragen, `RecalcStyleDuration`. KoliBri selbst ist nicht im Prüfstand, weil es eine eigene Kopie von
adopted-style-sheets bündelt (siehe Runde 1, Einwand 1.8).

**Grenzen:** Drei der fünf Szenarien sind Annahmen. Der Browser-Prüfstand misst das Theming isoliert, nicht das
Zusammenspiel mit dem Laden der Komponenten-Chunks. V1 und V9 sind nur in Bytes gemessen, nicht im Browser.

## Erstbewertung (R0)

Theme-CSS je Seitenaufruf, gzip KB (Δ ggü. V0) · Anfragen. In R0 entfernt der Icon-Split **alle** Icon-Klassen.

| Variante |                 S1 |                 S2 |                 S3 |                 S4 |                 S5 |
| -------- | -----------------: | -----------------: | -----------------: | -----------------: | -----------------: |
| V0       |   51,5 (±0 %) · 1× |   51,5 (±0 %) · 1× |   51,5 (±0 %) · 1× |   51,5 (±0 %) · 1× |   51,5 (±0 %) · 1× |
| V1       |  28,9 (−44 %) · 1× |  37,6 (−27 %) · 1× |   48,6 (−6 %) · 1× |   48,6 (−6 %) · 1× |   51,5 (±0 %) · 1× |
| V2       | 32,6 (−37 %) · 11× |  54,0 (+5 %) · 16× | 36,8 (−28 %) · 10× |  49,3 (−4 %) · 15× | 90,9 (+77 %) · 47× |
| V3       |  27,3 (−47 %) · 1× |  27,3 (−47 %) · 1× |  27,3 (−47 %) · 1× |  27,3 (−47 %) · 1× |  27,3 (−47 %) · 1× |
| V4       |  40,7 (−21 %) · 1× |  40,7 (−21 %) · 1× |  40,7 (−21 %) · 1× |  40,7 (−21 %) · 1× |  40,7 (−21 %) · 1× |
| V5       |   4,8 (−91 %) · 1× |  10,1 (−80 %) · 1× |  14,9 (−71 %) · 1× |  14,9 (−71 %) · 1× |  16,5 (−68 %) · 1× |
| V6       |  8,7 (−83 %) · 11× | 30,0 (−42 %) · 16× | 12,9 (−75 %) · 10× | 25,4 (−51 %) · 15× | 67,0 (+30 %) · 47× |
| V7       |  9,7 (−81 %) · 18× | 28,1 (−45 %) · 29× | 14,6 (−72 %) · 19× | 22,8 (−56 %) · 23× |  54,6 (+6 %) · 68× |
| V8       |   4,8 (−91 %) · 1× |  10,1 (−80 %) · 1× |   7,9 (−85 %) · 1× | 22,6 (−56 %) · 10× |  16,5 (−68 %) · 1× |

Erste Beobachtungen: Der Icon-Split allein halbiert das Theme. Lazy je Komponente (V2) spart nur auf kleinen Seiten
und wird im Katalog größer als heute. Die Bündelung aus Teilmenge, Dedup und Icon-Split (V5) ist in allen Szenarien
vorn.

## Kreuzverhör Runde 1 · Fakten, Annahmen, Vollständigkeit

Die Expertenrunde: fünf Mitglieder, jedes mit eigener Fachsicht. Offen ausgesprochen: Es sind KI-Rollen, keine Menschen.
Jeder Einwand wurde am Code, an den Rohdaten oder durch eine Nachmessung belegt oder verworfen. Das Urteil muss
einstimmig sein; wo die Runde uneins war, steht unter „Einigung", wie der Konsens zustande kam.
Urteile: **begründet** (Korrektur), **teilweise begründet** (Präzisierung), **unbegründet** (bleibt).

| Kürzel | Rolle                                | Sicht                                               |
| ------ | ------------------------------------ | --------------------------------------------------- |
| E1     | Messmethodik und Statistik (Vorsitz) | Zählregeln, Vergleichsbasis, Reproduzierbarkeit     |
| E2     | Browser-Performance und CSS-Engine   | Ladepfad, Kaskade, Style-Recalc, Kompression        |
| E3     | Build- und Bundling-Architektur      | Stencil, Rollup/Vite, Chunking, Tree-Shaking        |
| E4     | Barrierefreiheit und UX              | BITV/WCAG, Forced Colors, Sichtbarkeit, Icons       |
| E5     | Betrieb, Governance, Theme-Ökosystem | KoliBri-Releasekette, Kompatibilität, Theme-Autoren |

| #    | Einwand (wer)                                                                                              | Beleg                                                                                                                                                                                                                                                               | Urteil                                                                                                                                                                                                                      |
| ---- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1  | Vergleichsbasis ist das neu serialisierte Map-Modul (51,5 KB gzip), ausgeliefert werden aber 64,9 KB. (E1) | Zerlegung des realen Chunks: CSS-Strings 47,6 KB gzip, übriger Code 15,5 KB gzip (u. a. zweite Kopie von adopted-style-sheets in theme-default, Bund-Logo-Tabellen, KoliBri-Texte 2,0 KB). Die Varianten betreffen nur das CSS.                                     | **teilweise begründet** — Basis bleibt das Map-Modul (gleiche Serialisierung für alle Varianten), realer Chunk und Nicht-CSS-Anteil werden ausgewiesen; der Nicht-CSS-Anteil ist ein eigener, hier nicht untersuchter Hebel |
| 1.2  | Der Icon-Split entfernt alle Icon-Klassen; Fink-Komponenten zeigen dann keine Icons mehr. (E4, E5)         | `grep` in `packages/components/src/components`: 35 Codicons (z. B. `codicon-chevron-right` in Transfer-List, Carousel, App-Shell, Calendar, Image-List), kein Font Awesome; Website 144 Codicons. Ohne Klasse rendert der Icon-Font kein Zeichen.                   | **begründet** — Icon-Pack-Opt-in: Font Awesome nur auf Wunsch der App, Codicons nur mit genutzten Glyphen (`withIconSubset`)                                                                                                |
| 1.3  | Lazy je Komponente verliert die gemeinsame Kompression. (E2)                                               | Einzeln komprimierte Komponenten-Sheets: 63,5 KB gzip, ganzes Theme 51,5 KB. V2 im Katalog +77 %, in der Starter-App +5 %.                                                                                                                                          | **begründet** — Ohne Dedup ist jede Aufteilung kontraproduktiv; V2/V6 als Standard verworfen                                                                                                                                |
| 1.4  | Dedup verändert die Kaskade. (E2)                                                                          | 524 Regeln mit widersprüchlicher Reihenfolge bleiben komponenteneigen; `verify()` meldet für alle 46 Komponenten exakt die ursprüngliche Regelfolge; Layer-Reihenfolge steht im Basis-CSS jeder KoliBri-Komponente.                                                 | **unbegründet** — Risiko durch Konstruktion ausgeschlossen; die Screenshot-Tests von `@fink-ui/theme` bleiben trotzdem Abnahme-Gate                                                                                         |
| 1.5  | Build-Teilmenge (V1/V5) setzt voraus, dass die App ihre Komponenten kennt. (E3)                            | Fink registriert alle Tags über `defineCustomElements`; Fink-Komponenten rendern intern KoliBri-Komponenten (`fink-tag-input` → `fink-input-text`); Tags aus CMS-Inhalten sind zur Build-Zeit unbekannt. Ein fehlender Schlüssel ergibt eine ungestylte Komponente. | **begründet** — V5 nur als Opt-in mit generiertem Abhängigkeitsgraph und Lazy-Fallback für fehlende Schlüssel                                                                                                               |
| 1.6  | Dedup bringt bei Brotli nichts. (E3)                                                                       | V4: Brotli −1 %, gzip −21 %, geparstes CSS im Katalog −37 % (652,8 → 412,4 KB).                                                                                                                                                                                     | **teilweise begründet** — Nutzen getrennt ausweisen; Dedup nur kombiniert mit dem Icon-Split (neue Variante V4I)                                                                                                            |
| 1.7  | Bytes sind keine Ladezeit; Anfragen und Wasserfälle fehlen. (E2)                                           | Keine Zeitmessung in R0.                                                                                                                                                                                                                                            | **begründet** — Browser-Prüfstand gebaut                                                                                                                                                                                    |
| 1.8  | Laufzeit-APIs wirken erst, wenn KoliBri die neue Lib bündelt. (E5)                                         | `@public-ui/components` 5.0.0-beta.7 bündelt adopted-style-sheets in `dist/esm/index-CCBOrIgR.js` (keine Abhängigkeit im `package.json`); theme-default trägt eine weitere Kopie.                                                                                   | **begründet** — Varianten getrennt nach „mit Lib 1.2 möglich" und „braucht Lib + KoliBri-Release"; Nachmessung, ob Dedup ohne Lib-Änderung trägt                                                                            |
| 1.9  | Drei Szenarien sind Annahmen. (E1)                                                                         | Nur S2 (Vorlage) und S5 (Website) stammen aus Code.                                                                                                                                                                                                                 | **teilweise begründet** — gekennzeichnet; Rangfolge muss über alle fünf stabil sein                                                                                                                                         |
| 1.10 | Lazy verlängert die Unsichtbarkeit; ein gescheiterter Loader versteckt die Komponente dauerhaft. (E4)      | Im POC: Loader-Fehler → Komponente ohne Theme-CSS sichtbar (`tests/lazy-styles.test.ts`); Sichtbarkeitsdauer ungemessen.                                                                                                                                            | **teilweise begründet** — Fehlerpfad abgesichert, Zeit bis sichtbar wird im Browser gemessen                                                                                                                                |

**Einigung Runde 1:** Uneins war die Runde bei 1.5. E3 wollte V5 verwerfen, weil eine falsche Komponentenliste
stille Darstellungsfehler erzeugt; E1 hielt dagegen, dass V5 der größte Byte-Hebel für kleine Apps ist (−90 % in S1).
Konsens: V5 bleibt, aber nur als Opt-in, und nur mit Lazy-Fallback, der fehlende Schlüssel nachlädt statt
ungestylt zu rendern.

## Optimierungsrunde 1

| #    | Maßnahme                                                                                                                                   | Ergebnis                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| O1.1 | Icon-Pack-Opt-in statt Entfernen (zu 1.2)                                                                                                  | `GLOBAL` 127,2 → 7,6 KB roh mit den 35 Fink-Codicons. V3 −46 % statt −47 %, V5 in S1 5,4 statt 4,8 KB       |
| O1.2 | Neue Variante V4I: Dedup + Icon-Opt-in für das ganze Theme (zu 1.6)                                                                        | 17,1 KB gzip (−67 %) ohne jedes App-Wissen                                                                  |
| O1.3 | Neue Variante V9 Co-Location, gemessen gegen die echten Entry-Chunks von Fink (Grenzkosten des angehängten Theme-Teils)                    | S2 24,7 KB (−52 %), 10 Anfragen; Katalog 44,6 KB (−13 %)                                                    |
| O1.4 | Neue Variante V7p: Lazy + `modulepreload` der Fragmente der Seite                                                                          | siehe Browser-Tabellen                                                                                      |
| O1.5 | Laufzeit-POC in adopted-style-sheets (Fragment-Listen, Lazy-Loader, `preloadThemeStyles`, Fehlerpfad) und Browser-Prüfstand (zu 1.7, 1.10) | Tests grün; im Browser wird jede Komponente sichtbar                                                        |
| O1.6 | Minifizierung mit lightningcss                                                                                                             | −1 … −4 % (V0 51,5 → 49,4 KB); theme-default ist bereits minifiziert. Nicht weiter verfolgt                 |
| O1.7 | Dedup ohne Lib-Änderung (zu 1.8): Fragmente im Modul als Konstanten, Schlüssel zur Laufzeit verkettet                                      | gleiche Größe wie als Liste (16,7 KB gzip, `poc/stufe1.mjs`); trägt also schon mit adopted-style-sheets 1.2 |

Ergebnis nach Runde 1 (R1), Theme-CSS je Seitenaufruf, gzip KB (Δ ggü. V0) · Anfragen:

| Variante |                 S1 |                 S2 |                 S3 |                 S4 |                 S5 |
| -------- | -----------------: | -----------------: | -----------------: | -----------------: | -----------------: |
| V0       |   51,5 (±0 %) · 1× |   51,5 (±0 %) · 1× |   51,5 (±0 %) · 1× |   51,5 (±0 %) · 1× |   51,5 (±0 %) · 1× |
| V1       |  28,9 (−44 %) · 1× |  37,6 (−27 %) · 1× |   48,6 (−6 %) · 1× |   48,6 (−6 %) · 1× |   51,5 (±0 %) · 1× |
| V2       | 32,6 (−37 %) · 11× |  54,0 (+5 %) · 16× | 36,8 (−28 %) · 10× |  49,3 (−4 %) · 15× | 90,9 (+77 %) · 47× |
| V3       |  27,9 (−46 %) · 1× |  27,9 (−46 %) · 1× |  27,9 (−46 %) · 1× |  27,9 (−46 %) · 1× |  29,0 (−44 %) · 1× |
| V4       |  40,7 (−21 %) · 1× |  40,7 (−21 %) · 1× |  40,7 (−21 %) · 1× |  40,7 (−21 %) · 1× |  40,7 (−21 %) · 1× |
| V4I      |  17,1 (−67 %) · 1× |  17,1 (−67 %) · 1× |  17,1 (−67 %) · 1× |  17,1 (−67 %) · 1× |  18,1 (−65 %) · 1× |
| V5       |   5,4 (−90 %) · 1× |  10,7 (−79 %) · 1× |  15,5 (−70 %) · 1× |  15,5 (−70 %) · 1× |  18,1 (−65 %) · 1× |
| V6       |  9,2 (−82 %) · 11× | 30,6 (−41 %) · 16× | 13,5 (−74 %) · 10× | 26,0 (−50 %) · 15× | 68,5 (+33 %) · 47× |
| V7       | 10,3 (−80 %) · 18× | 28,7 (−44 %) · 29× | 15,2 (−70 %) · 19× | 23,4 (−55 %) · 23× |  56,1 (+9 %) · 68× |
| V8       |   5,4 (−90 %) · 1× |  10,7 (−79 %) · 1× |   8,5 (−83 %) · 1× | 23,2 (−55 %) · 10× |  18,1 (−65 %) · 1× |
| V9       |   8,6 (−83 %) · 6× | 24,7 (−52 %) · 10× |  13,6 (−74 %) · 9× |  19,3 (−62 %) · 5× | 44,6 (−13 %) · 12× |

Ganze Sitzung (alle Seiten der App besucht), gzip KB: In den Fachverfahrens-Szenarien S3/S4 laden V4I 17,1 KB,
V5 15,5 KB, V8 37,5 KB, V7 48,1 KB, V6 57,8 KB und V2 81,1 KB (+58 %). Lazy spart auf der ersten Seite und zahlt
über die Sitzung drauf.

Browser nach Runde 1 (HTTP/1.1), ms bis alle Komponenten gestylt und sichtbar:

| Variante |  S1 |    S2 |  S3 |    S4 |    S5 |
| -------- | --: | ----: | --: | ----: | ----: |
| V0       | 655 |   658 | 652 |   654 |   662 |
| V4I      | 468 |   473 | 468 |   470 |   485 |
| V2       | 843 | 1.042 | 861 | 1.010 | 1.860 |
| V5       | 407 |   441 | 460 |   466 |   485 |
| V7       | 896 | 1.230 | 913 | 1.092 | 2.298 |
| V7p      | 830 | 1.087 | 869 |   940 | 2.205 |
| V8       | 411 |   444 | 429 |   967 |   483 |

## Kreuzverhör Runde 2 · Methodik und Modell (geprüft am Stand nach Optimierungsrunde 1)

| #   | Einwand (wer)                                                                                                                                    | Beleg                                                                                                                                                                                                                                                                                                           | Urteil                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 2.1 | Der Prüfstand spricht HTTP/1.1; Chromium öffnet je Host höchstens 6 Verbindungen. Das benachteiligt alle Varianten mit vielen Anfragen. (E1, E2) | Nachmessung mit HTTP/2: V7 in S2 1.230 → 799 ms, V7p 1.087 → 649 ms, V2 im Katalog 1.860 → 1.152 ms; V4I und V5 unverändert (1 Theme-Anfrage).                                                                                                                                                                  | **begründet** — HTTP/2 ist Hauptwert, HTTP/1.1 ausgewiesen. Die Rangfolge bleibt: Kein Lazy-Wert erreicht V4I                    |
| 2.2 | Mehr adoptierte Sheets je Shadow Root kosten Laufzeit. (E2)                                                                                      | Katalog: V4I adoptiert 298 Sheet-Referenzen (60 Objekte) statt 184 (44). Style-Recalc HTTP/2: V4I 6,0 ms, V0 7,5 ms. Lazy ohne Preload 36,1 ms (Styles treffen gestaffelt ein, jede Ankunft löst einen Recalc aus), mit Preload 4,4 ms.                                                                         | **unbegründet** für die Zahl der Sheets (weniger CSS wiegt schwerer); **begründet** für Lazy ohne Preload — Lazy nur mit Preload |
| 2.3 | Die erste Recalc-Messung lieferte 0 ms. (E1)                                                                                                     | `Performance.enable` wurde erst nach dem Laden aufgerufen; Chromium zählt Metriken erst ab dann.                                                                                                                                                                                                                | **begründet** — korrigiert, alle Browserwerte neu gemessen                                                                       |
| 2.4 | Co-Location (V9) bringt weniger als erwartet und bindet das Theme an den Bibliotheks-Build. (E3, E5)                                             | Der an einen JS-Chunk angehängte Theme-Teil komprimiert kaum mit (S2 24,7 KB gegenüber 10,7 KB bei V5); Sitzung im Katalog +48 %. Funktioniert nur für das eingebaute Theme; `addFinkThemes` und fremde KoliBri-Themes bräuchten einen zweiten Weg; Eingriff in die von Fink neu gebauten KoliBri-Entry-Chunks. | **begründet** — V9 verworfen                                                                                                     |
| 2.5 | Der Hybrid V8 glänzt nur auf der Einstiegsseite, für die er gebaut ist. (E1, E5)                                                                 | S3: 438 ms, 16,2 KB übertragen; Direkteinstieg S4: 739 ms, 34,8 KB, 19 Anfragen. Braucht Routen-Wissen im Build.                                                                                                                                                                                                | **teilweise begründet** — nur als spätere Ausbaustufe für große Fachverfahren                                                    |
| 2.6 | SSR: Fink rendert serverseitig mit Declarative Shadow DOM (`dist/ssr`). (E4)                                                                     | Im SSR-Fallback beschriftet `patchStyle()` die `<style>`-Elemente nach Position (`data-theming-custom-component` usw.); mit mehr als einem Komponenten-Sheet landen zusätzliche Sheets unter `data-theming-unknown`. Eine V5-Teilmenge muss alle serverseitig gerenderten Tags enthalten.                       | **teilweise begründet** — Beschriftung für Fragmente in Stufe 2 anpassen (offener Punkt); SSR-Seiten nutzen V4I                  |
| 2.7 | Ein großer Chunk wird bei jeder Theme-Änderung ganz neu geladen; feine Chunks wären cachefreundlicher. (E5)                                      | Theme-Releases fallen mit Bibliotheks-Releases zusammen, dann laden auch die Komponenten-Chunks neu.                                                                                                                                                                                                            | **teilweise begründet** — als Kriterium K10 mit 5 % in die Matrix                                                                |
| 2.8 | Server komprimieren on-the-fly oft mit gzip-1 bis -6 oder Brotli 4–5. (E1)                                                                       | Starter-App, Summe aller Chunks: V4I spart −62 % (gzip-1), −67 % (gzip-6/-9), −63 % (Brotli 5/11); V5 −74 … −79 %; V7 −22 … −59 %.                                                                                                                                                                              | **teilweise begründet** — Spanne ausgewiesen; Rangfolge unverändert                                                              |
| 2.9 | Die neue Lib-API vergrößert jede KoliBri-App. (E3)                                                                                               | +435 Byte gzip in adopted-style-sheets.                                                                                                                                                                                                                                                                         | **unbegründet** — gegenüber 34 KB Ersparnis vernachlässigbar, ausgewiesen                                                        |

**Einigung Runde 2:** Uneins war die Runde bei der Reihenfolge von V4I und V5. E1 gewichtete die Bytes (V5 bis −90 %),
E3 und E5 die Fehlbedienung und die Kompatibilität (V5 braucht App-Wissen, SSR und `addFinkThemes` müssen
mitgedacht werden). Konsens: Stufenplan statt Entweder-oder. V4I ist der Standard für alle, V5 ein Opt-in darauf. Die
Matrix-Sensitivität bestätigt das: Bekommen die Bytes 10 Punkte mehr Gewicht, liegt V5 vorn, bei 10 Punkten weniger V4I.

## Optimierungsrunde 2

| #    | Maßnahme                                                                                                                                | Ergebnis                                                                                                           |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| O2.1 | HTTP/2-Prüfstand als Hauptwert (zu 2.1)                                                                                                 | Tabelle unten                                                                                                      |
| O2.2 | Recalc-Metrik korrigiert (zu 2.3)                                                                                                       | Tabelle unten                                                                                                      |
| O2.3 | V9 verworfen (zu 2.4), V8 zurückgestellt (zu 2.5)                                                                                       | —                                                                                                                  |
| O2.4 | Mindestgröße gemeinsamer Fragmente festgelegt: 1 KB                                                                                     | 0 B: 86 Sheets, V4I im Katalog 16,2 KB · 1 KB: 67 Sheets, 17,1 KB · 16 KB: keine geteilten Fragmente mehr, 28,1 KB |
| O2.5 | Lazy-API bleibt, aber nur als Fallback für V5 und für `preloadThemeStyles` (zu 2.2)                                                     | Lazy ohne Preload wird nicht empfohlen                                                                             |
| O2.6 | Kompatibler Icon-Standard für Stufe 1 gemessen: Font Awesome Opt-in, Codicons **vollständig** (Apps mit eigenen Codicons brechen nicht) | 20,9 KB gzip (−59 %), 14,6 KB Brotli (−53 %); mit Codicon-Subset 16,7 KB (−68 %)                                   |

Browser, HTTP/2 (Endstand), ms bis gestylt · übertragene KB · Anfragen · Style-Recalc ms:

| Variante |                     S1 |                      S2 |                     S3 |                     S4 |                        S5 |
| -------- | ---------------------: | ----------------------: | ---------------------: | ---------------------: | ------------------------: |
| V0       |  657 · 58,6 · 3× · 3,3 |   664 · 58,6 · 3× · 4,6 |  657 · 58,6 · 3× · 3,2 |  663 · 58,6 · 3× · 4,2 |     675 · 58,8 · 3× · 7,5 |
| V4I      |  476 · 24,2 · 3× · 2,0 |   484 · 24,2 · 3× · 2,9 |  473 · 24,2 · 3× · 1,8 |  480 · 24,2 · 3× · 2,6 |     499 · 25,4 · 3× · 6,0 |
| V2       | 736 · 40,3 · 13× · 6,0 | 855 · 61,7 · 18× · 10,7 | 763 · 44,5 · 12× · 6,4 | 822 · 57,1 · 17× · 8,0 | 1.152 · 99,2 · 49× · 33,9 |
| V5       |  413 · 12,5 · 3× · 2,0 |   449 · 17,8 · 3× · 2,7 |  469 · 22,6 · 3× · 2,1 |  471 · 22,6 · 3× · 2,7 |     510 · 25,4 · 3× · 5,9 |
| V7       | 660 · 18,4 · 20× · 4,4 | 799 · 37,0 · 31× · 11,0 | 694 · 23,4 · 21× · 4,7 | 749 · 31,5 · 25× · 8,4 | 1.129 · 64,8 · 70× · 36,1 |
| V7p      | 523 · 18,6 · 20× · 1,4 |  649 · 37,2 · 31× · 2,1 | 541 · 23,5 · 21× · 1,6 | 611 · 31,7 · 25× · 2,3 |  1.007 · 65,3 · 70× · 4,4 |
| V8       |  420 · 13,2 · 3× · 2,1 |   450 · 18,4 · 3× · 3,1 |  438 · 16,2 · 3× · 2,1 | 739 · 34,8 · 19× · 8,2 |     507 · 25,4 · 3× · 5,5 |

Die übertragenen KB enthalten HTML, Lib und Header (in allen Varianten gleich). V5 und V8 sind in S5 identisch mit V4I,
weil dort alle Komponenten gebraucht werden.

Brotli und geparstes CSS je Seitenaufruf (R1):

| Variante |                      S1 |                       S2 |                      S3 |                       S4 |                       S5 |
| -------- | ----------------------: | -----------------------: | ----------------------: | -----------------------: | -----------------------: |
| V0       |        30,9 · CSS 162,8 |         30,9 · CSS 369,4 |        30,9 · CSS 217,8 |         30,9 · CSS 318,7 |         30,9 · CSS 652,8 |
| V4I      | 11,5 (−63 %) · CSS 43,0 | 11,5 (−63 %) · CSS 162,9 | 11,5 (−63 %) · CSS 76,8 | 11,5 (−63 %) · CSS 134,7 | 12,1 (−61 %) · CSS 297,1 |
| V5       |  4,5 (−85 %) · CSS 43,0 |  7,9 (−74 %) · CSS 162,9 | 10,7 (−65 %) · CSS 76,8 | 10,7 (−65 %) · CSS 134,7 | 12,1 (−61 %) · CSS 297,1 |
| V7       |  8,5 (−73 %) · CSS 43,0 | 24,2 (−22 %) · CSS 162,9 | 12,7 (−59 %) · CSS 76,8 | 19,8 (−36 %) · CSS 134,7 | 46,9 (+52 %) · CSS 297,1 |
| V8       |  4,5 (−85 %) · CSS 43,0 |  7,9 (−74 %) · CSS 162,9 |  6,6 (−79 %) · CSS 76,8 | 19,2 (−38 %) · CSS 134,7 | 12,1 (−61 %) · CSS 297,1 |

Alle Tabellen (auch V1–V3, V6, V9, Sitzungswerte, Sensitivitäten) erzeugt `node poc/tables.mjs` aus den Rohdaten.

## Gewichtete Vergleichsmatrix

Punkte 1 (schlecht) bis 5 (gut), Stand nach Runde 2. Varianten, die in Runde 1 durch eine bessere ersetzt wurden
(V4 → V4I, V6/V7 → V7p), stehen nicht mehr in der Matrix.

| Kriterium                                          | Gewicht |       V0 |       V1 |       V2 |       V3 |      V4I |       V5 |      V7p |       V8 |       V9 |
| -------------------------------------------------- | ------: | -------: | -------: | -------: | -------: | -------: | -------: | -------: | -------: | -------: |
| K1 Download Einstiegsseite (gzip)                  |    20 % |        1 |        2 |        2 |        3 |        4 |        5 |        3 |        5 |        3 |
| K2 Download ganze Sitzung/App (gzip)               |    10 % |        3 |        3 |        1 |        4 |        5 |        5 |        2 |        4 |        2 |
| K3 Zeit bis gestylt (Browser, Slow 4G)             |    15 % |        2 |        2 |        1 |        3 |        4 |        5 |        2 |        4 |        3 |
| K4 Anfragen und Wasserfall-Risiko                  |     5 % |        5 |        5 |        1 |        5 |        5 |        5 |        1 |        3 |        3 |
| K5 Laufzeit: geparstes CSS, Style-Recalc           |     5 % |        1 |        1 |        1 |        3 |        4 |        4 |        4 |        4 |        4 |
| K6 Darstellungssicherheit (Kaskade, Icons)         |    10 % |        5 |        4 |        5 |        4 |        4 |        4 |        4 |        4 |        4 |
| K7 Aufwand und Fehlbedienungsrisiko für App-Teams  |    10 % |        5 |        2 |        5 |        4 |        4 |        2 |        3 |        2 |        5 |
| K8 Umsetzungsaufwand Lib/Theme-Build               |     5 % |        5 |        3 |        3 |        4 |        3 |        2 |        2 |        1 |        1 |
| K9 Kompatibilität (Multi-Theme, SSR, Releasekette) |    10 % |        5 |        3 |        3 |        4 |        4 |        3 |        3 |        3 |        1 |
| K10 Cache-Effizienz bei Theme-Updates              |     5 % |        2 |        2 |        4 |        2 |        2 |        2 |        5 |        4 |        4 |
| K11 Robustheit (Fehlerpfad, Sichtbarkeit)          |     5 % |        5 |        3 |        2 |        5 |        5 |        3 |        2 |        3 |        3 |
| **Gewichtete Summe**                               |   100 % | **3,20** | **2,60** | **2,50** | **3,60** | **4,05** | **3,95** | **2,80** | **3,65** | **3,00** |

Rang: 1. V4I (4,05) · 2. V5 (3,95) · 3. V8 (3,65) · 4. V3 (3,60) · 5. V0 (3,20) · 6. V9 (3,00) · 7. V7p (2,80) · 8. V1 (2,60) · 9. V2 (2,50). Sensitivität (`node poc/matrix.mjs`): K1 +10 Punkte zulasten K7/K9 → V5 4,20 vor V4I
4,05; K1 −10 Punkte → V4I 4,05 vor V3 und V5 (je 3,70).

**Kriterien im Detail und Bewertungsgrundlage**

| Kriterium                  | Was gemessen oder geprüft wird                                                       | Skala (Beispiele)                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1 Download Einstiegsseite | gzip-KB des Theme-CSS beim ersten Seitenaufruf, S1–S4                                | 5: ≤ 11 KB im Mittel (V5, V8) · 4: ≈ 17 KB (V4I) · 3: 10–28 KB je nach Seite (V3, V7p, V9) · 1: 51,5 KB (V0)                                            |
| K2 Download ganze Sitzung  | gzip-KB, wenn alle Seiten der App besucht sind (S3/S4) und im Katalog (S5)           | 5: ≤ 18 KB (V4I, V5) · 2: 42–76 KB (V7p, V9) · 1: bis 91 KB (V2)                                                                                        |
| K3 Zeit bis gestylt        | Browser, HTTP/2, Median, S1–S5                                                       | 5: 413–510 ms (V5) · 4: 473–499 ms (V4I), V8 mit Ausreißer S4 739 ms · 2: 657–675 ms (V0), 523–1.007 ms (V7p) · 1: bis 1.152 ms (V2)                    |
| K4 Anfragen und Wasserfall | Theme-Anfragen je Seite, Verhalten unter HTTP/1.1                                    | 5: eine Anfrage · 3: 5–19 · 1: bis 70                                                                                                                   |
| K5 Laufzeit                | geparstes CSS je Seite, `RecalcStyleDuration`                                        | 4: −54 … −74 % CSS, Recalc ≤ V0 · 1: unverändert bzw. Recalc ×5 ohne Preload                                                                            |
| K6 Darstellungssicherheit  | Kaskadengleichheit (`verify()`), Icon-Vollständigkeit                                | 5: unverändert · 4: kaskadengleich durch Konstruktion, Icon-Subset muss die App-Icons kennen                                                            |
| K7 App-Teams               | Konfiguration, Fehlerbilder bei falscher Bedienung                                   | 5: nichts zu tun · 4: Opt-in nur für Font Awesome/weitere Icons · 2: Komponentenliste/Plugin, Fehler = ungestylte Komponente (gemildert durch Fallback) |
| K8 Umsetzungsaufwand       | Änderungen in Lib, Theme-Build, Fink-Build, KoliBri                                  | 4–3: nur Theme-Build (V3, V4I) · 2: Lib + Build-Plugin · 1: Routen-/Entry-Chunk-Eingriffe (V8, V9)                                                      |
| K9 Kompatibilität          | bestehende Themes, `addFinkThemes`, fremde KoliBri-Themes, SSR, Releasekette KoliBri | 4: mit Lib 1.2 lauffähig (V4I) · 3: braucht Lib + KoliBri-Release oder SSR-Abgleich · 1: nur für das eingebaute Theme (V9)                              |
| K10 Cache-Effizienz        | Granularität bei Theme-Updates                                                       | 5: Fragment-Chunks · 2: ein Chunk                                                                                                                       |
| K11 Robustheit             | Fehlerpfad, Sichtbarkeit, Offline                                                    | 5: kein Nachladen · 3: Nachladen nur als Fallback · 2: jede Komponente hängt an einer eigenen Anfrage                                                   |

## Potenziale

Wie weit sich die Download-Größe senken lässt (Theme-CSS, kalter Cache, je Seitenaufruf):

| Stufe                                                                             |                       gzip |                     Brotli | Zeit bis gestylt (HTTP/2) | Voraussetzung                                |
| --------------------------------------------------------------------------------- | -------------------------: | -------------------------: | ------------------------: | -------------------------------------------- |
| heute (V0)                                                                        |                    51,5 KB |                    30,9 KB |                657–675 ms | —                                            |
| Stufe 1, kompatibler Icon-Standard (Codicons voll, Font Awesome Opt-in)           |            20,9 KB (−59 %) |            14,6 KB (−53 %) |            nicht gemessen | Theme-Build                                  |
| Stufe 1 mit Codicon-Subset (V4I)                                                  | 16,7–18,1 KB (−65 … −68 %) | 11,3–12,1 KB (−61 … −63 %) |  473–499 ms (−26 … −28 %) | Theme-Build, App meldet zusätzliche Icons an |
| Stufe 3, Build-Teilmenge (V5)                                                     |  5,4–18,1 KB (−65 … −90 %) |  4,5–12,1 KB (−61 … −85 %) |  413–510 ms (−24 … −37 %) | Lib 1.3 (Fallback), App-Komponentenliste     |
| Untergrenze: seitengenaue Teilmenge, gebündelt (V8 auf der Einstiegsseite, S1–S3) |  5,4–10,7 KB (−79 … −90 %) |   4,5–7,9 KB (−74 … −85 %) |                420–450 ms | Routen-Wissen im Build                       |

Die Spannen laufen über die Szenarien S1–S5. Kleinere Hebel: Minifizierung −1 … −4 %. Nicht adressiert und nicht
untersucht: die 15,5 KB gzip Nicht-CSS-Code im realen Fink-Theme-Chunk (Abschnitt Ausgangslage); ob dieser Code
gebraucht wird, ist offen.

## SSR ohne Shadow DOM: ein globales Theme-Bundle

**Zielbild (Vorgabe Auftraggeber).** Der Server rendert alle `kol-*`- und `fink-*`-Komponenten **ohne Shadow Root und
ohne `<style>` je Komponente**. Ein einziges globales CSS aus dem Theme-Paket – maximal minifiziert, mit Source-Map,
einmal eingebunden und cachebar – stylt beliebig viele Instanzen. Erst die Hydration im Client hängt die Shadow Roots an;
ab dann gilt das gekapselte Theme über adopted-style-sheets. Das Bundle ist bewusst nicht selektiv, aber gegen eine
konkrete Bibliothek gebaut (`kol-*` oder `fink-*`). Es muss die Basis-Styles der Komponenten-Bibliothek und das ganze
Layering enthalten. Für die erste Umsetzung mit Fink (SPA) ist das nicht nötig; für die Studie ist es zentral.

**Messgegenstand.** Basis-CSS von 50 KoliBri- und 47 Fink-Komponenten (aus dem ESM-Build von `@fink-ui/components`
0.1.16), das Fink-Theme (Status quo und Stufe 1 ohne Font Awesome), Markup aus `@public-ui/hydrate` 5.0.0-beta.7
(Stencil 4.45.3). Testseite mit 10 Komponenten (97 Elemente: Heading, 3 Buttons, Input, Checkbox, Select, Alert,
Card, Badge, Link, Akkordeon). Rohdaten: [`poc/data/ssr-bundle.md`](./poc/data/ssr-bundle.md),
[`poc/data/ssr-perf.md`](./poc/data/ssr-perf.md).

### Was Stencil heute liefert

- Stencil hat den Modus `serializeShadowRoot: 'scoped'` bereits eingebaut: Light DOM, jedes interne Element trägt eine
  Scope-Klasse (`sc-kol-button-default`), der Host `…-h`, Slot-Wrapper `…-s`. Hosts bekommen `s-id`, umgehängte
  Slot-Inhalte der App `s-sn`, aber **keine** Scope-Klasse.
- Style-Tags schreibt Stencil im Modus `scoped` **einmal je Komponententyp**, mit Declarative Shadow DOM **einmal je
  Instanz** (Testdokument mit 2× `kol-button`, `kol-input-text`, `kol-card`: 3 Tags/63,3 KB gegen 4 Tags/46,7 KB).
- Fink rendert heute mit `'declarative-shadow-dom'` (`dist/ssr/index.mjs`). Für das Zielbild reichen Optionen, die
  `@public-ui/hydrate` schon hat: `fullDocument: false` und `serializeShadowRoot: 'scoped'` liefern ein Fragment ohne
  `<style>` und ohne Shadow Root (gemessen an `kol-button`, `kol-badge`, `fink-button`, `fink-tabs`). Fink kapselt
  das in einem eigenen Paket `@fink-ui/hydrate` (E2); nach KoliBri wandert die Option erst später.

### Warum BEM allein nicht kapselt

Jede KoliBri-Komponente hat eine BEM-Wurzelklasse, aber ihr CSS zielt nicht nur auf den eigenen Block. Gezählt über
Basis- und Theme-CSS der 50 KoliBri-Komponenten (Näherung je Selektor):

| Selektoren                     |    Anzahl |
| ------------------------------ | --------: |
| gesamt                         |    10.756 |
| nur Klassen des eigenen Blocks | 959 (9 %) |
| mit Klassen anderer Blöcke     |     8.726 |
| mit Element- oder `*`-Selektor |     1.472 |

Häufigste fremde Blöcke: `kol-button` 4.269×, `kol-form-field` 1.598×, `kol-alert` 1.544× – Komponenten rendern intern
Teile anderer Blöcke. Ohne Shadow-Grenze träfen die Regeln eines Akkordeons auch einen darin verschachtelten echten
`kol-button`, und Element-Regeln griffen in Slot-Inhalte der App. Ein globales Bundle braucht deshalb eine **Grenze**
je Komponente.

### Zwei Kapselungsvarianten

|                 | **SC – Stencil-Scope-Klassen**                                         | **TS – Tag-Scope (Vorschlag Auftraggeber)**                                                                                |
| --------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Kapselung       | Stencils `scopeCss` hängt an jeden Selektorteil `.sc-<tag>-default`    | `@scope (<tag>) to ([s-id] > *, [s-sn])`: unter dem Tag-Namen, Grenze am Inhalt verschachtelter Hosts und an Slot-Inhalten |
| `:host`         | `.sc-<tag>-default-h`                                                  | `:scope`                                                                                                                   |
| Spezifität      | +1 Klasse je Selektorteil (verschiebt Gewichte innerhalb eines Layers) | wie im Shadow Root (Selektoren ohne `:scope` bekommen keine Zusatz-Spezifität)                                             |
| Geteilte Blöcke | einmal, Scope als `:is(.sc-a,.sc-b,…)` per CSS-Nesting                 | einmal, `@scope (:is(kol-a,kol-b,…))`                                                                                      |
| Browser         | überall                                                                | `@scope` ist Baseline seit Firefox 146 (Dez. 2025); ältere Browser ignorieren die Regeln → bis zur Hydration ungestylt     |

Bei SC ist Stencils `scopeCss` direkt genutzt (Abgleich mit der echten SSR-Ausgabe: 50/50 identisch). Beide Varianten
setzen die Layer-Reihenfolge an den Anfang, fassen gleiche Layer-Blöcke zusammen und kopieren nur Blöcke mit
Reihenfolge-Konflikten je Komponente (Stufe 1: 147 Blöcke).

### Größe des Bundles (Basis KoliBri + Basis Fink + Theme, minifiziert mit lightningcss)

| Bundle                                                    |  minifiziert |        gzip |      Brotli | Source-Map |
| --------------------------------------------------------- | -----------: | ----------: | ----------: | ---------: |
| SC, Theme Status quo                                      |   1.198,6 KB |    100,1 KB |     69,2 KB | 1.408,7 KB |
| SC, Theme Stufe 1                                         |     707,3 KB |     61,3 KB |     43,9 KB |   846,1 KB |
| **TS, Theme Status quo**                                  |     915,6 KB |     71,8 KB |     44,6 KB | 1.074,3 KB |
| **TS, Theme Stufe 1**                                     | **533,7 KB** | **42,9 KB** | **28,8 KB** |   649,0 KB |
| zum Vergleich: nur Basis-CSS, Stencil-Ausgabe ohne Dedup  |     729,5 KB |     54,5 KB |     39,9 KB |          – |
| TS Stufe 1 mit voller Tag-Liste als Grenze statt `[s-id]` |     884,3 KB |     49,9 KB |     29,9 KB |          – |

TS ist um ein Viertel bis ein Drittel kleiner als SC, weil die Scope-Information einmal je Block statt je Selektorteil
steht. Das Bundle mit Basis **und** Theme ist kleiner als Stencils Basis-CSS allein ohne Dedup.

### Treue im Browser (Chromium 158)

Seite A: SSR-Markup + nur das Bundle, kein JS. Seite B: Fink im Client (Shadow DOM, adoptiertes Theme). Verglichen
werden 21 berechnete Eigenschaften je Element.

| Fall                                                                   |                   SC |           TS |
| ---------------------------------------------------------------------- | -------------------: | -----------: |
| Layer-Reihenfolge nur im Bundle                                        | 11 von 97 abweichend |     4 von 97 |
| Layer-Reihenfolge als erstes CSS im Dokument                           |             7 von 97 | **0 von 97** |
| … und ohne BEM-Klasse `kol-select` am Host (Markup von Hand angepasst) |             0 von 97 |     0 von 97 |

Zwei Ursachen, beide gefunden:

1. **Layer-Reihenfolge.** `fink.css` importiert über `fonts.css` → `icon-fonts.css` die Datei `kolicons/style.css`,
   die `@layer kol-component` deklariert. Lädt sie vor dem Bundle, steht `kol-component` im Dokument an unterster Stelle.
   Im Shadow DOM harmlos (eigener Baum), global kippt es die Reihenfolge. Zusätzlich entfernt lightningcss die
   vorangestellte Reihenfolge beim Minifizieren, weil sie sich aus der Dateireihenfolge ergibt. Abhilfe: die Reihenfolge
   als allererstes CSS im `<head>` und nach dem Minifizieren wieder voranstellen.
2. **BEM-Klasse am Host.** KoliBri setzt am Host von `kol-select` die Klasse `kol-select` – dieselbe wie am inneren
   `<select>`. Im Shadow DOM erreicht die Regel den Host nicht; mit SC schon (Host trägt auch die Scope-Klasse) und
   bekommt `padding-right: 16px`. Bei TS gelten Regeln ohne `:scope` nur für Nachfahren, der Fehler tritt nicht auf.

Slot-Inhalte der App (`<p>` in Card und Akkordeon) haben in A und B identische berechnete Styles.

**Erweiterte Testseite (18 Komponenten, 211 Elemente, Präfix `fink` wie in Finks SSR).** Zusätzlich die Muster, die
die ersten 10 Komponenten nicht abdecken: `@container` (`kol-tabs`, `fink-stat-card`), `:dir()` (`kol-combobox`),
`@supports` (`kol-meter`), Dialog (`::backdrop` greift nur bei `showModal()`, also erst nach der Hydration) und vier
Fink-Komponenten (`fink-stat-card`, `fink-chip`, `fink-stepper`, `fink-empty-state`, die intern `fink-heading`,
`fink-icon` und `fink-input-checkbox` rendern). Gerendert in zwei Durchläufen wie Finks SSR-Wrapper (Fink-Hydrate,
dann `@public-ui/hydrate` mit `setTagTransformer`), Bundle mit `PREFIX=fink` gebaut.

| Fall (TS, Theme Stufe 1)                                                |                  abweichende Elemente |
| ----------------------------------------------------------------------- | ------------------------------------: |
| Grenze `[s-id]` (verschachtelter Host ausgeschlossen)                   |                            22 von 211 |
| Grenze `[s-id] > *` (verschachtelter Host gehört zur Eltern-Komponente) |        21 von 211, alle in `kol-tabs` |
| … ohne die nicht umgehängten Tab-Inhalte                                | 4 von 211, alle in `kol-tabs` (Höhen) |

Zwei weitere Befunde:

3. **Grenze am verschachtelten Host.** Im Shadow DOM stylt die Eltern-Komponente den Host einer verschachtelten
   Komponente noch, denn er liegt in ihrem Shadow Tree; nur dessen Inneres nicht. `fink-empty-state` setzt so die
   Schriftgröße seiner `fink-heading` (16 statt 20 px). Die Grenze ist deshalb `to ([s-id] > *, [s-sn])`, nicht
   `to ([s-id], [s-sn])`.
4. **Benannte Slots werden nicht umgehängt.** In `kol-tabs` bleiben die Inhalte `<p slot="tab-0">` im Light-DOM-SSR
   mit `hidden` direkt am Host stehen, statt in das Tab-Panel umgehängt zu werden. Ohne JS ist der Tab-Inhalt
   unsichtbar; die 4 verbleibenden Abweichungen sind die daraus folgenden Höhen. Das ist ein Markup-Thema des
   Light-DOM-SSR (Stencil `scoped` bzw. KoliBri-Tabs), nicht des Bundles: Das CSS stimmt für alle übrigen Elemente.
   Mit Declarative Shadow DOM verteilt der Browser benannte Slots selbst. Ursache: KoliBri baut die Panels per DOM-API
   und setzt das `slot`-Attribut nur, wenn `HTMLCollection` existiert; Stencils Server-DOM kennt es nicht. Eine
   Nachbearbeitung des Fragments (Inhalt in das Panel hängen, `hidden` entfernen) macht den aktiven Tab ohne JS
   sichtbar; nach der Hydration holt Stencil die Inhalte an den Host zurück, der Tab-Wechsel funktioniert, 0
   Konsolenfehler (`poc/ssr-tabs.mjs`, Chromium; E5).

Statisch über alle 97 Komponenten geprüft: 29 `@keyframes`, keine zwei mit gleichem Namen und anderem Inhalt; global
überschreiben sich also keine Animationen.

### Kosten im Browser je Seitenaufruf

Parse-Zeit und Style-Berechnung fallen bei **jedem** Seitenaufruf an, auch aus dem Cache – unabhängig von der
Build-Zeit. Chromium 158, CPU 4× gedrosselt, lokaler Server ohne Netz-Drosselung, Median aus 7 Läufen:

| Seite                 | Bundle min | CSS parsen | Style-Recalc | erstes Bild | fertig gestylt |
| --------------------- | ---------: | ---------: | -----------: | ----------: | -------------: |
| A SSR + SC Status quo | 1.205,5 KB |    56,2 ms |     133,2 ms |      340 ms |         340 ms |
| A SSR + SC Stufe 1    |   710,7 KB |    35,3 ms |      57,7 ms |      212 ms |         212 ms |
| A SSR + TS Status quo |   921,8 KB |    52,1 ms |     146,3 ms |      324 ms |         324 ms |
| A SSR + TS Stufe 1    |   536,6 KB |    36,6 ms |      68,5 ms |      228 ms |         228 ms |
| B Client (Shadow DOM) |          – |    14,8 ms |      57,4 ms |      104 ms |         716 ms |

Bei A ist das erste Bild schon vollständig gestylt; bei B zeigt das erste Bild die Seite ohne Komponenten, alle zwölf
sind nach 716 ms sichtbar. Das Bundle kostet 35–56 ms Parse-Zeit; Font Awesome im Status quo verdoppelt den
Style-Recalc. Stufe 1 (Icon-Pack-Opt-in) zahlt sich also auch für SSR aus. Nicht gemessen: echte Geräte, echtes Netz,
Firefox und Safari.

### Bewertung

**TS ist die bessere Variante für das globale Bundle:** 30 % kleiner (42,9 statt 61,3 KB gzip in Stufe 1), Spezifität
wie im Shadow Root, keine Abhängigkeit von Stencils Scope-Klassen und ohne den `kol-select`-Fehler gleich auf Anhieb
treu. Preis: Abhängigkeit von `@scope` (Baseline seit Dezember 2025) und von Stencils SSR-Attributen `s-id`/`s-sn` als
Grenze; ersetzt man `[s-id]` durch die volle Tag-Liste der Bibliothek, wächst das Bundle auf 884 KB minifiziert (49,9 KB
gzip). SC bleibt als Rückfallebene für Browser ohne `@scope`.

**Weiteres Potenzial bis zum Minimum** (Build-Zeit spielt keine Rolle): die 147 kopierten Blöcke durch feinere
Zerlegung auflösen; wiederholtes `.kol-button`-Styling als einen Block über `@scope (:is(…))` ausgeben, wo es heute
unter mehreren Hosts steht; die Teilmenge je Projekt (V5) auch für das SSR-Bundle anbieten; lightningcss mit
Browser-Zielen statt ohne Ziele.

### Anforderungen und Entscheidungen

| Punkt                                                                                     | Entscheidung                                                                                                           |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Asset-URLs (Icon-Fonts) im Bundle umschreiben – `kolicons` lieferte zunächst 404          | umsetzen                                                                                                               |
| Tag-Präfix (`kol`/`fink`) als Build-Parameter, Theme-Paket gegen eine konkrete Bibliothek | umsetzen (TS)                                                                                                          |
| Fink-eigenes CSS ohne Layer (582 Regeln)                                                  | wie KoliBri: Basis in `kol-*`-Basis-Layern, Theme-Anteil als `FINK-*` im Fink-Theme (97 Tags), kein eigener Layer (E1) |
| CSS der App ohne Layer schlägt vor der Hydration alle `kol-*`-Layer                       | in Kauf nehmen; im Projekt optimierbar                                                                                 |
| Host-Regeln des Bundles nach der Hydration gegen `:host` im Shadow Root                   | später prüfen                                                                                                          |
| Layer-Reihenfolge als erstes CSS im Dokument                                              | umsetzen (gemessen nötig)                                                                                              |
| Wo Bundle und Generator liegen                                                            | Generator in adopted-style-sheets, Bundle im Theme-Paket `@fink-ui/theme-default` → `@fink-ui/components` (E3)         |
| SSR-Paket                                                                                 | eigenes `@fink-ui/hydrate` für alle 97 Komponenten; KoliBri ohne Code-Änderung (E2)                                    |

## Umsetzungsplan

Kurzfassung; der ausführbare Plan mit Sessions, Eingaben, Schritten, Abnahme und Entscheidungen steht in
[UMSETZUNGSPLAN.md](./UMSETZUNGSPLAN.md).

**Stufe 1 — Theme-Build (kein Lib-Release nötig).** Repository `fink-design-system/component-library`, Paket
`packages/theme`; optional zusätzlich upstream in `@public-ui/theme-default`, dann profitieren alle KoliBri-Themes.

1. Rollup-Schritt „Fragmente": `poc/lib/fragments.mjs` als Build-Plugin übernehmen; erzeugt das Theme-Modul mit
   Fragment-Konstanten und zur Laufzeit verketteten Schlüsseln (Form B, `poc/stufe1.mjs`), Mindestgröße 1 KB,
   `verify()` als Build-Abbruch bei Abweichung.
2. Icon-Packs als Opt-in: Font Awesome aus `GLOBAL` lösen und nur auf Wunsch der App laden (z. B.
   `<html data-fink-icons="fontawesome">`, ausgewertet im Global Script vor `register()`); Codicons zunächst
   vollständig (kompatibel, −59 %), Subset auf die Fink-Glyphen plus angemeldete App-Icons als zweiter Schritt
   (−68 %). Muss vor dem ersten Styling feststehen, weil `CSS_STYLE_CACHE` das Ergebnis je Tag cacht.
3. Abnahme: Screenshot-Tests von `packages/theme` (`pnpm test`) ohne Abweichung; `poc/measure.mjs` als Größenbudget
   in der CI (Starter-App ≤ 21 KB gzip Theme-CSS).

**Stufe 2 — adopted-style-sheets 1.3 und KoliBri.** Repository `deleonio/adopted-style-sheets`, danach
`public-ui/kolibri` (bündelt die Lib).

1. POC dieses Branches reviewen und härten: Fragment-Listen, Lazy-Loader, `preloadThemeStyles`, Fehlerpfad;
   SSR-Beschriftung der Fallback-`<style>`-Elemente für mehrere Komponenten-Sheets (Einwand 2.6); README.
2. KoliBri-Release mit adopted-style-sheets 1.3; danach im Fink-Theme Form A (Listen) statt Verkettung → gemeinsame
   `CSSStyleSheet`-Objekte, geparstes CSS −54 … −74 %.
3. Abnahme: `tests/lazy-styles.test.ts` plus Browser-POC (`poc/browser`) gegen die neue Lib.

**Stufe 3 — Build-Teilmenge als Opt-in.** Repository `fink-design-system/component-library`.

1. Abhängigkeitsgraph Fink-Komponente → KoliBri-Theme-Schlüssel aus den Quellen generieren (z. B.
   `fink-tag-input` → `KOL-INPUT-TEXT`).
2. API für die Komponentenliste (Option des Loaders oder Bundler-Plugin, das `fink-*`/`Fink*`-Nutzung findet); alle
   übrigen Schlüssel als Lazy-Loader registriert, damit nichts ungestylt bleibt (Einigung Runde 1).
3. `create-app`-Vorlagen mit vorbelegter Liste; Abnahme: E2E der Vorlagen ohne Konsolenfehler, Screenshot-Gleichheit.

**Stufe 4 (nur bei Bedarf)** — Hybrid V8 mit Routen-Preload für große Fachverfahren.

**SSR ohne Shadow DOM (unabhängig von Stufe 1–4, nach der Fink-SPA).** Repositories
`fink-design-system/component-library` und `deleonio/adopted-style-sheets`; KoliBri ohne Code-Änderung.

1. Paketschnitt: `@fink-ui/theme-default` hängt von `@fink-ui/components` ab, die App registriert das Theme (E3, E6).
2. `@fink-ui/hydrate`: beide Durchläufe (Fink, dann `@public-ui/hydrate` mit `setTagTransformer`) je HTML-Fragment
   mit `fullDocument: false` und `serializeShadowRoot: 'scoped'` (E2).
3. Generator in adopted-style-sheets (additiv), aufgerufen im Build von `@fink-ui/theme-default`:
   `theme-ssr.min.css` + Source-Map nach Variante TS, Tag-Präfix `fink`, Asset-URLs umschreiben, Layer-Reihenfolge
   nach dem Minifizieren voranstellen.
4. Fink: eigenes Komponenten-CSS in Layer überführen (E1).
5. Abnahme: `poc/ssr-diff.mjs` über **alle** 97 Komponenten mit 0 Abweichungen, Slot-Prüfung, Parse-Budget aus
   `poc/ssr-perf.mjs`.
6. Später (Phase K): Light-DOM-Option und Tabs-Fix nach KoliBri, SSR-Bundle für `@public-ui/theme-*`.

## Offene Punkte

- Nicht-CSS-Code im realen Theme-Chunk (15,5 KB gzip): Herkunft im Einzelnen und Notwendigkeit nicht untersucht.
- SSR-Beschriftung bei Fragment-Listen (Einwand 2.6) ist im POC nicht umgesetzt.
- V1 und V9 sind nur in Bytes gemessen; der Browser-Prüfstand misst das Theming ohne KoliBri-Komponenten-Chunks.
- Das KoliBri-Theme selbst (theme-default) könnte die Fragmente upstream erzeugen; nicht mit dem KoliBri-Team abgestimmt.
- SSR ohne Shadow DOM: Treue für 18 der 97 Komponenten (50 KoliBri, 47 Fink) geprüft; benannte Slots (`kol-tabs`) per Nachbearbeitung gelöst, nur in Chromium geprüft; Host-Regeln des Bundles nach der Hydration,
  Firefox/Safari und echte Geräte nicht gemessen.

## Reproduktion

```bash
cd docs/studie-download-size/poc
npm install
node extract-maps.mjs                         # lädt @fink-ui/components 0.1.16 und theme-default von npm
node measure.mjs > data/measure-output.md     # Bytes je Variante und Szenario, Sensitivitäten → data/results.json
node stufe1.mjs                               # Stufe 1: Listen vs. Verkettung, kompatibler Icon-Standard
node matrix.mjs                               # gewichtete Matrix und Sensitivität
(cd ../../.. && pnpm install)                 # Lib-Quellen für den Browser-POC
node browser/build.mjs && node browser/run.mjs && H2=1 node browser/run.mjs
node tables.mjs                               # alle Tabellen dieses Reports aus den Rohdaten
```

Der Browser-POC braucht Playwright mit Chromium und `openssl` (für HTTP/2). Einzelne Zahlen aus Ad-hoc-Messungen
lassen sich mit den Skripten in [`poc/explore/`](./poc/explore/README.md) nachrechnen.

SSR ohne Shadow DOM (zusätzlich `@public-ui/hydrate@5.0.0-beta.7` und `@stencil/core@4.45.6` per `npm pack` nach
`.packages/` entpacken, siehe Kopf von `poc/ssr-extract-base.mjs`):

```bash
npm run ssr:base       # Basis-CSS je Komponente aus dem Fink-Build
npm run ssr:bundle     # Bundles SC und TS, je Status quo und Stufe 1
npm run ssr:compare    # Screenshots, berechnete Styles A vs. B, Slot-Inhalte
npm run ssr:perf       # Parse-Zeit und Style-Recalc
npm run ssr:fragment   # Fragment-Modus: 0 style-Tags, kein Shadow Root (E2)
npm run ssr:tabs       # benannte Slots in fink-tabs: vor/nach der Hydration (E5)
```
