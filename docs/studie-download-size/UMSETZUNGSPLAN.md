# Umsetzungsplan: Theming-Download-Größe und SSR ohne Shadow DOM

Stand 13.12.2026. Grundlage: [Studie](./README.md) mit Messwerten und POCs in [`poc/`](./poc). Dieser Plan ist so
geschnitten, dass jede **Session** in einer eigenen Coding-Session umgesetzt werden kann: Jede nennt Repository,
Eingaben, Schritte, Abnahme und offene Entscheidungen. Eine neue Session braucht nur diesen Plan, die Studie und den
genannten Branch.

## Überblick

Zwei Spuren auf einer gemeinsamen Grundlage (P0). Spur A senkt die Download-Größe der SPA (heute 51,5 KB gzip
Theme-CSS). Spur B liefert SSR ohne Shadow DOM mit einem globalen Theme-Bundle (Variante TS, „Tag-Scope").

**Randbedingungen (Entscheidung Auftraggeber, 13.12.2026):**

- Alles wird im Monorepo `fink-design-system/component-library` umgesetzt.
- `deleonio/adopted-style-sheets` ändert sich nur additiv, ohne Breaking Change. Insbesondere hält
  `A11yUi.THEMES` weiter das verkettete CSS als String, weil KoliBri eine eigene Kopie der Bibliothek bündelt, die
  `THEMES` und `CSS_STYLE_CACHE` auf `window` mitliest.
- KoliBri (`@public-ui/*`) bekommt vorerst keine Feature- und keine Codeänderung. Erlaubt ist ein
  Dependency-Update von adopted-style-sheets, solange es abwärtskompatibel ist. Fink nutzt sonst nur, was KoliBri
  heute anbietet: `register`, `transformTagName`, `@public-ui/hydrate` mit `setTagTransformer`, `fullDocument`,
  `serializeShadowRoot`.
- Die Zwischenebene wandert später nach KoliBri (Phase K), wenn die Fink-Umsetzung sich bewährt hat.

| Session | Spur | Repository                                       | Ziel                                                                                    | hängt ab von | Messbares Ergebnis                                           |
| ------- | ---- | ------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------ |
| P0      | A+B  | `fink-design-system/component-library` + Website | Paketschnitt: Bibliothek ohne Theme, Theme privat im Website-Repo (E3, E6)              | –            | kein Zyklus, App registriert das Theme, Snapshots gleich     |
| A1      | A    | `fink-design-system/component-library`           | Icon-Pack-Opt-in (Font Awesome raus aus GLOBAL) – umgesetzt                             | P0           | GLOBAL 25,3 → 6,3 KB gzip                                    |
| A2      | A    | `fink-design-system/component-library`           | Fragment-Dedup im Theme-Build – umgesetzt                                               | A1           | `dist/index.mjs` 44,2 → 22,0 KB gzip                         |
| A3      | A    | `deleonio/adopted-style-sheets`                  | Release 1.3 (additiv): Fragment-Listen, Lazy-Loader, `preloadThemeStyles`               | –            | Release, Tests grün, Kompatibilitätstest mit KoliBri         |
| A4      | A    | `public-ui/kolibri` (nur Dependency) + Monorepo  | KoliBri mit rc.9; Fink-Theme als Fragment-Listen – umgesetzt (KOL-*, 0.6.0)             | A2, A3, B1   | geparstes CSS −54 … −74 %                                    |
| A5      | A    | `fink-design-system/component-library`           | Build-Teilmenge als Opt-in mit Lazy-Fallback                                            | A4           | 5,4–18,1 KB gzip je Szenario                                 |
| B1      | A+B  | `fink-design-system/component-library`           | Fink-Komponenten an den Theme-Mechanismus anschließen (E1) – umgesetzt                  | P0           | 97 Tags im Fink-Theme, Snapshots abgenommen                  |
| B2      | B    | `fink-design-system/component-library`           | Layer-Reihenfolge im Dokument absichern – Schritt 1                                     | P0           | Reihenfolge im Browser korrekt                               |
| B3      | B    | `adopted-style-sheets` + Monorepo                | Generator `theme-ssr.min.css` (+ Map) im Build von `@fink-ui/theme-default` – umgesetzt | B1, B2       | Bundle im Theme-Paket, 0 Abweichungen auf der Testseite      |
| B4      | B    | `fink-design-system/component-library`           | Neues Paket `@fink-ui/hydrate`: alle 97 Komponenten als Light-DOM-Fragment – umgesetzt  | B3           | Fragment ohne `<style>` und ohne Shadow Root                 |
| B5      | B    | `fink-design-system/component-library`           | Benannte Slots im Light-DOM-SSR (`kol-tabs`) ohne KoliBri-Änderung (E5) – umgesetzt     | B4           | `fink-tabs` 0 Abweichungen                                   |
| B6      | B    | `fink-design-system/component-library`           | Treue-Prüfstand für alle 97 Komponenten in der CI – umgesetzt                           | B3, B4       | CI-Test, 0 Abweichungen                                      |
| B7      | B    | `fink-design-system/component-library`           | Bundle auf das Minimum optimieren – umgesetzt                                           | B6           | kleiner als 42,9 KB gzip / 534 KB min, weiter 0 Abweichungen |
| B8      | B    | offen                                            | Host-Regeln des Bundles nach der Hydration                                              | B4           | später (Entscheidung Auftraggeber)                           |
| K1–K3   | –    | `public-ui/kolibri`                              | Zwischenebene nach KoliBri ziehen (Phase K, Features und Code)                          | B3, B4, B5   | später, wenn die Fink-Umsetzung sich bewährt hat             |

Seit Revision 2 von P0 (13.12.2026) liegt das Theme-Paket `@fink-ui/theme-default` wieder in
`fink-design-system/component-library` (`packages/theme-default`, veröffentlicht ab 0.4.0). Sessions, die das Theme
ändern (A1, A2, B1, B3), arbeiten dort; „Theme-Paket“ meint in diesem Plan dieses Paket. Die Themes anderer
Design-Systeme liegen privat im Website-Repo.

Reihenfolge-Empfehlung: **P0** zuerst (ändert Paketnamen und Abhängigkeitsrichtung für alle weiteren Sessions), dann
**A1 → A2** (größter Effekt) und parallel **B1 → B2 → B3 → B4**, A3 jederzeit; B6 als Prüfstein vor **B7**. A4 hängt am KoliBri-Release mit dem Dependency-Update.

## Regeln für alle Sessions

- Branch je Session vom Default-Branch des Repositorys (`develop` bei `component-library` und adopted-style-sheets).
- Tests, Lint und Typechecks nur im betroffenen Paket. Je Fix genau einen Check ergänzen, der den Fall reproduziert.
- Zahlen in der Abnahme kommen aus den Skripten, nicht aus Schätzungen. Größen: gzip Stufe 9, Brotli Qualität 11.
- Abweichungen vom Plan, die die Realität erzwingt, im Plan nachtragen (Doku folgt der Realität).
- Prüfstände der Studie liegen in `deleonio/adopted-style-sheets`, Branch `claude/determined-ride-7hddp7`,
  Ordner `docs/studie-download-size/poc/` (Aufrufe im Abschnitt [Reproduktion](./README.md#reproduktion)).

## Entscheidungen vor Beginn

| Nr. | Frage                                              | Empfehlung / Entscheidung                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | betrifft       |
| --- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| E1  | Layer für das CSS der 47 Fink-eigenen Komponenten  | **entschieden:** kein eigener Layer. Fink-Komponenten werden wie KoliBri-Komponenten behandelt: Basis-CSS in `kol-a11y`/`kol-global`/`kol-component`, Theme-Anteil als `FINK-*`-Schlüssel im Fink-Theme in `kol-theme-*`. Das Fink-Theme deckt alle 97 Tags ab (50 KoliBri, 47 Fink)                                                                                                                                                                                                                                                       | B1, B2, A1, A2 |
| E2  | Light-DOM-Option für SSR                           | **entschieden:** `renderToString(fragment, { lightDom: true })` in `@fink-ui/hydrate` (B4) setzt `fullDocument: false` und `serializeShadowRoot: 'scoped'`; SSR rendert nur HTML-Fragmente je Komponente; die Option fügt keinen `<link>` ein, die Seite bindet das Theme-Bundle einmal statisch als erstes Stylesheet im `<head>` ein. Später nach `@public-ui/hydrate` (K1)                                                                                                                                                              | B4, K1         |
| E3  | Wo der SSR-Bundle-Generator liegt und das Bundle   | **entschieden:** Generator allgemein in `adopted-style-sheets` (Theme-Map + Basis-CSS + Tag-Präfix → Bundle mit Source Map); jedes Theme-Paket ruft ihn im eigenen Build auf und liefert das Bundle aus. Fink: `@fink-ui/theme-default` (abgeleitet von `@public-ui/theme-default`, 97 `fink-*`-Schlüssel, keine `kol-*`-Tag-Namen, BEM-Klassen von `@public-ui`) hängt von `@fink-ui/components` ab; das private `@fink-ui/theme` entfällt. Weitere Themes nach demselben Muster, z. B. `@fink-ui/theme-kern` aus `@public-ui/theme-kern` | P0, B3         |
| E4  | Wie die App Font Awesome anfordert                 | **entschieden:** Import-Opt-in. `FINK_FONTAWESOME` aus `@fink-ui/theme-default/icons/fontawesome` hängt sein CSS per `append` an `GLOBAL` des Themes `fink`: `register([FINK, FINK_FONTAWESOME], …)`. Ohne Import 0 Byte; `@fink-ui/theme-default/auto` bleibt ohne Font Awesome. SSR: `theme-ssr.min.css` ohne Font Awesome, Zusatzdatei `theme-ssr-fontawesome.min.css` nach dem Bundle                                                                                                                                                  | A1, B3         |
| E5  | Fix für benannte Slots                             | **entschieden (Variante A, geprüft):** `@fink-ui/hydrate` hängt nach dem Rendern das i-te Kind von `fink-tabs` an die Stelle von `<slot name="tabpanel-slot-i">` im Panel i, entfernt `hidden` und setzt `slot="tabpanel-slot-i"`. Der Fix im KoliBri-Code folgt später (K2)                                                                                                                                                                                                                                                               | B5, K2         |
| E6  | Theme-Aktivierung in der SPA nach dem Paketschnitt | **entschieden:** Grundmodell wie KoliBri, die App registriert das Theme: `import { FINK } from '@fink-ui/theme-default'; register(FINK, …)`; dazu ein Komfort-Einstieg `import '@fink-ui/theme-default/auto'`, der Komponenten und Theme registriert. Breaking Change für Fink 0.1.x in Kauf genommen                                                                                                                                                                                                                                      | P0             |

---

## Grundlage

### P0 · Paketschnitt: Theme-Paket hängt von den Komponenten ab

**Repository:** `fink-design-system/component-library`.

**Ausgangslage, Nachtrag aus dem Code (13.12.2026, Commit `fa5e54e`):** Das Theme-Paket enthält mehr als `FINK`:

- `src/info.ts`: eine globale Theme-Registry (`globalThis[Symbol.for('fink.themes')]`) mit `defineFinkTheme`,
  `addFinkThemes`, `onFinkThemesChange`, `setFinkThemeRegistrar`, `getFinkThemes`, dazu Tokens und
  Override-Bausteine. `@fink-ui/components` re-exportiert das öffentlich (`src/index.ts`, ADR-08).
- `src/index.ts`: `FINK`, `createTheme`, `buildFinkTheme` (eigene Themes auf Fink, KoliBri-Default oder fremden
  KoliBri-Themes), `withTagNames`, `injectTokens`, KoliBri-Texte (`FINK_TRANSLATION_PATCHES`, aus der installierten
  `@public-ui/components`-Version erzeugt).
- Weitere Nutzer in `@fink-ui/components`: `ssr/index.mjs` und `scripts/build-ssr.mjs` (SSR), `scripts/themes.test.mjs`,
  `scripts/bundle-theme-types.mjs`, Dev-Seite; Doku `docs/arc42*.md` (ADR-03 „privat, gebündelt“, ADR-08),
  `docs/kolibri-integration.md`, `README.md`; Workflow `update-snapshots.yml`.
- Folge: Dreht man nur die Abhängigkeit um, braucht `@fink-ui/components` das Theme weiter für SSR, Tests und
  Dev-Seite. Das wäre ein Zyklus im Workspace, und die Reihenfolge von `pnpm -r build` wäre nicht mehr eindeutig.

**Stand 13.12.2026: umgesetzt und revidiert, Review offen** in
[component-library#38](https://github.com/fink-design-system/component-library/pull/38) (Commits `d82b651` Umbenennung,
`a796a44` Aufteilung, `155a10c` Theme raus) und
[fink-design-system.github.io#36](https://github.com/fink-design-system/fink-design-system.github.io/pull/36) (Theme
privat in `themes/default`). Lokal grün nach der Revision: components (Lint, Format, Spec 6/6, Node 11/11), hydrate 2/2,
Adapter (Build, Lint, Format), create-app Unit 6/6 und Vorlagen 9 × 30/30 inkl. SSR, Lockfile frozen.

**Revision (Auftraggeber, 13.12.2026):** Die Bibliothek liefert nur Komponenten und Adapter, kein Theme. Das Theme-Paket
ist kein Teil der Bibliothek, sondern ein privates Paket im Website-Repo, und wird nicht veröffentlicht. Folgen:
`packages/theme-default`, `update-snapshots.yml` und der Patch für `@public-ui/visual-tests` entfallen in der
Bibliothek; die Vorlagen von create-app laufen ohne Theme (ungestylt, Konsolenhinweis); `@fink-ui/hydrate` nimmt das
Theme als Option `theme` oder aus der Registry und entfernt ohne Theme KoliBris vorläufiges `visibility: hidden`. Für
0.2.0 wird nur `@fink-ui/hydrate` zusätzlich öffentlich. Das Theme-Paket wird im Website-Repo erst nach 0.2.0 in den
Workspace aufgenommen (Code braucht die Registry aus 0.2.0). Externe Apps bekommen ab 0.2.0 kein Theme von npm.

**Revision 2 (Auftraggeber, 13.12.2026, nach 0.3.0):** Das Grundtheme `@fink-ui/theme-default` liegt wieder in der
Bibliothek (`packages/theme-default`) und erscheint ab 0.4.0 auf npm, mit derselben Version wie die Bibliothek (ADR-16
in component-library, PR #40). Nur dieses Theme: Stil-Adaptionen anderer Design-Systeme bleiben private Pakete im
Website-Repo, je Design-System ein eigenes. Screenshot-Tests ohne PNGs im Git (Workflow „Visual Baseline“ legt die
Referenz als Artifact ab, Vorbild public-ui/kolibri). Die Vorlagen von create-app installieren und melden das Theme an.
`@fink-ui/components` bringt weiterhin kein Theme mit (ADR-14).

**Entscheidungen D1–D3 (Auftraggeber, 13.12.2026):**

- **D1 – Registry → `@fink-ui/components`:** Registry (`registerFinkTheme`, `getFinkBaseTheme`, `addFinkThemes`,
  `onFinkThemesChange` …) und KoliBri-Texte liegen in `src/themes.ts` der Bibliothek, auch einzeln als
  `dist/themes.mjs` (ohne Stencil-Laufzeit, in Node ladbar). Tokens, `FINK`, `defineFinkTheme` und die
  Override-Bausteine bleiben im Theme-Paket; es liefert `FINK_DEFAULT_THEME` (`info`, `css`, `theme`, `build`).
- **D2 – SSR/Tests umziehen:** SSR als neues Paket `@fink-ui/hydrate` (Code unverändert aus `dist/ssr`; der
  Fragment-Modus aus E2 folgt in B4), `themes.test.mjs` im Theme-Paket. Die Dev-Seite lädt das gebaute Theme über eine
  bedingte Stencil-Kopie aus `packages/theme-default` nach `www/theme` (keine Paketabhängigkeit, kein Zyklus).
- **D3 – hart mit Konsolenhinweis:** Ab 0.2.0 meldet die App das Theme an (`registerFinkTheme(theme)`; in der Website
  `import '@fink-ui/theme-default/auto'`). Ohne Theme registriert das Global Script die Elemente ohne Styles und warnt;
  ein später angemeldetes Theme registriert es nachträglich. Vorlagen und Doku sind im selben Schritt umgestellt.
- **Abweichung vom Entwurf:** `/auto` meldet nur das Theme an und ruft `defineCustomElements()` nicht selbst auf. Grund:
  Die Adapter (FinkProvider, Vue-Plugin, Angular-Bootstrap) rufen es ohnehin; ein zweiter Aufruf würde das Global
  Script doppelt ausführen.

**Ausgangslage (gelesen auf `develop`, 13.12.2026):** `packages/theme` heißt `@fink-ui/theme`, ist `"private": true`
(Version 0.1.0) und hängt nur von `@public-ui/theme-default` ab. `@fink-ui/components` führt es als
`devDependency` (`workspace:*`), importiert es in `src/global/script.ts` (`buildFinkTheme`, `FINK`,
`FINK_THEME_NAME`, `injectTokens`, `setFinkThemeRegistrar`, …) und kopiert in `stencil.config.ts` daraus `assets`,
`inject-assets.css` (als `fonts.css`) und `tokens.css`. Die Abhängigkeit zeigt also von den Komponenten zum Theme.

**Befund KoliBri (gelesen in `@public-ui/hydrate` 5.0.0-beta.7):** Beim Stylen sucht KoliBri das Theme-CSS über
`element.tagName` (also `FINK-BUTTON`); beim Registrieren wandelt es die Schlüssel mit `transformTagName` um, außer
`GLOBAL` und `PROPERTIES`. Ein Theme mit nur `FINK-*`-Schlüsseln funktioniert damit ohne KoliBri-Änderung.

**Schritte:**

1. `packages/theme` → `packages/theme-default`, Paketname `@fink-ui/theme-default`, veröffentlicht (nicht mehr
   `private`). Abhängigkeiten: `@fink-ui/components` (peer + dev, `workspace:*`), `@public-ui/theme-default`.
2. Theme-Schlüssel im Quelltext als `FINK-*` statt `KOL-*` ausgeben (Ableitung aus `@public-ui/theme-default` beim
   Build umbenennen); keine `kol-*`-Tag-Namen mehr im Theme.
3. `@fink-ui/components`: Import von `@fink-ui/theme-default` aus `src/global/script.ts` und die Asset-Kopie aus
   `stencil.config.ts` entfernen; Tokens, Schriften und Icon-Fonts liefert das Theme-Paket selbst aus.
4. Registrierung nach E6: `register(FINK, …)` in der App; Einstieg `@fink-ui/theme-default/auto` für den Einzeiler.
   Eigene Themes (`addFinkThemes`, `setFinkThemeRegistrar`) auf das neue Modell umstellen.
5. Vorlagen in `packages/create-app`, Doku-Seite und READMEs anpassen; Migrationshinweis (Breaking Change 0.1.x →
   0.2.0).

**Abnahme:** `pnpm install` ohne Zyklus-Warnung; Theme-Snapshots und Komponenten-Tests unverändert; eine Vorlage aus
`packages/create-app` startet mit `@fink-ui/theme-default/auto` gestylt.

---

## Spur A – Download-Größe der SPA

### A1 · Icon-Pack-Opt-in

**Repository:** `fink-design-system/component-library`, Pakete `packages/theme-default` und `packages/components`.

**Warum:** Font Awesome macht 18,8 KB gzip des GLOBAL-Sheets aus und wird von Fink nicht genutzt. Ohne Font Awesome,
mit allen Codicons: 20,9 KB gzip (−59 %), ohne Konfiguration der App ([Studie, Stufe 1](./README.md#umsetzungsplan)).

**Eingaben:** `poc/lib/css-rules.mjs` (`splitRules`, `joinRules`, `isIconRule`, `withIconSubset`),
`poc/stufe1.mjs` (Form B, kompatibler Icon-Standard), `packages/theme-default/rollup.config.js`,
`packages/theme-default/src/index.ts`.

**Schritte:**

1. Im Rollup-Build von `packages/theme-default` einen Schritt ergänzen, der aus dem GLOBAL-Sheet des Themes alle
   Font-Awesome-Regeln (`isIconRule` und nicht `codicon`) entfernt.
2. Diese Regeln als eigenes Theme-Modul ausliefern (E4): Einstieg `@fink-ui/theme-default/icons/fontawesome` mit
   `FINK_FONTAWESOME`, einem Theme mit gleichem Namen (`fink`), nur `GLOBAL`, Option `append: true`. Die App
   registriert es zusammen mit `FINK` in **einem** `register`-Aufruf, weil `CSS_STYLE_CACHE` das Ergebnis je Tag
   beim ersten Styling cacht; ein späteres Anhängen wirkt nicht auf schon gestylte Komponenten (README).
3. Font-Awesome-`@font-face` auf Dokumentebene ebenfalls nur bei Opt-in: eigene Datei
   `@fink-ui/theme-default/icons/fontawesome.css`; das Standard-CSS des Theme-Pakets enthält nur Codicons und
   KoliBri-Icons (heute importiert `fink.css` → `fonts.css` → `icon-fonts.css` alle drei Icon-Fonts).
4. SSR (mit B3): `theme-ssr.min.css` ohne Font Awesome, Zusatzdatei `theme-ssr-fontawesome.min.css`, die die Seite
   nach dem Bundle einbindet.
5. README von `packages/theme-default`: Opt-in dokumentieren.

**Abnahme:**

- `pnpm --filter @fink-ui/theme-default test` (visuelle Snapshots, Firefox) ohne neue Abweichung.
- Größe: `poc/measure.mjs` gegen das neue Theme, Ziel ≤ 21 KB gzip Theme-CSS (Studie: 20,9 KB).
- Ein Browser-Test mit der in KoliBri gebündelten Kopie von adopted-style-sheets: ohne `FINK_FONTAWESOME` kein
  `fa-`-Selektor im adoptierten CSS einer `fink-*`-Komponente, mit `FINK_FONTAWESOME` vorhanden (`append` mit der
  KoliBri-Kopie ist bisher nicht geprüft).

**Stand 13.12.2026 (component-library, PR #40, Release 0.4.0):** umgesetzt bis auf Schritt 4 (folgt mit B3).

- Abweichung von Schritt 2: kein zweites Theme mit `append`, sondern ein Wrapper. `withFontAwesome(FINK_DEFAULT_THEME)`
  aus `@fink-ui/theme-default/icons/fontawesome` hängt die Regeln im selben Patch-Aufruf an GLOBAL an (auch für eigene
  Themes auf Fink- oder KoliBri-Basis). Damit entfällt das Problem mit `CSS_STYLE_CACHE` und der ungeprüfte
  `append`-Pfad der KoliBri-Kopie. Dazu `addFontAwesome(theme)` und `FONTAWESOME_CSS`.
- Abweichung von Schritt 3: `@font-face` bleibt für alle drei Icon-Fonts auf Dokumentebene (`fink.css`). Schriften
  lädt der Browser erst, wenn ein Glyph sie braucht; ohne die Klassen bleibt Font Awesome also ungeladen.
- Rollup-Plugin `scripts/rollup/icon-split.mjs` (postcss): entfernt die Regeln beim Bündeln, legt je Layer-Kette einen
  Block an und entdoppelt die in `@public-ui/theme-default` doppelt enthaltenen Keyframes.
- Gemessen (gzip -9, Literal des GLOBAL-Sheets): 25,3 → 6,3 KB; Font Awesome als Opt-in 19,1 KB. Ziel ≤ 21 KB erfüllt.
- Browser (Chromium, create-app React-Vorlage, KoliBri 5.0.0-beta.7 mit gebündelter Kopie): ohne Opt-in 0
  `fa-`-Selektoren im adoptierten CSS von `fink-button`, mit `withFontAwesome` 2.479, Codicons in beiden; 0 Fehler.
- Screenshot-Tests laufen mit dem Opt-in (`scripts/visual-theme.mjs`), weil die Test-App `fa-solid` setzt. Die erste
  Referenz entsteht mit dem Merge auf `develop`; ein Vergleich „vorher/nachher“ ist deshalb nicht möglich.

### A2 · Fragment-Dedup im Theme-Build

**Repository:** `fink-design-system/component-library`, `packages/theme-default`.

**Warum:** Gleiche Regeln mehrerer Komponenten-Sheets stehen heute mehrfach im Chunk. Dedup + A1 = 17,1–18,1 KB gzip
(−65 … −67 %), läuft mit adopted-style-sheets 1.2 unverändert.

**Eingaben:** `poc/lib/fragments.mjs` (`buildFragments` mit Zyklus-Privatisierung, `verify`), `poc/stufe1.mjs`
(Form B: Fragmente zur Laufzeit verkettet).

**Schritte:**

1. `fragments.mjs` als Rollup-Plugin übernehmen: erzeugt das Theme-Modul mit Fragment-Konstanten und je Tag einen
   verketteten String (Form B). Mindestgröße eines Fragments 1 KB.
2. `verify()` als Build-Abbruch: je Tag muss die Verkettung regelgleich zum Original sein (Studie: 0 Abweichungen).
3. Größenbudget in die CI: `poc/measure.mjs` (oder eine schlanke Kopie) gegen `dist`, Grenze 18,5 KB gzip.

**Abnahme:** Snapshots unverändert; Budget grün; Build bricht bei `verify`-Abweichung ab (ein Test dafür).

**Stand 13.12.2026 (component-library, PR #40, Release 0.4.0):** umgesetzt.

- `scripts/rollup/fragment-dedup.mjs` mit `fragments.mjs` und `css-rules.mjs` aus der Studie. Abweichung: Regeltexte
  ohne Leerzeichen-Normalisierung (Strings in `content` bleiben gleich; die Sheets sind minifiziert). Mindestgröße
  1 KB (gegenüber 0 B nur 0,3 KB gzip mehr). `verify()` bricht den Build ab; Test in `scripts/build.test.mjs`.
- Zusätzlich gefunden: `@public-ui/theme-default` bündelt loglevel, rgba-convert, KoliBri-Enums, Logo-Tabellen und
  geteilte Zustände, nur um `KoliBri.createTheme` aufzurufen (≈ 13 KB gzip). `scripts/rollup/theme-default-slim.mjs`
  behält Sheets und `DEFAULT` und setzt die gleichwertige Funktion ein; ein Test vergleicht `DEFAULT` mit dem
  Original (Name, Sheets, Optionen, Features). Gehört eigentlich in public-ui (Hinweis für A4).
- Gemessen (gzip -9, unminifiziertes `dist`): `dist/index.mjs` 44,2 → 22,0 KB. Was `/auto` lädt (mit dem Chunk für
  Tokens und Overrides): 32,0 KB. Budget in `pnpm test` (`scripts/size-budget.mjs`): 34 KB. Die 18,5 KB des Plans
  bezogen sich auf die Theme-Map allein; Tokens, Overrides und JS kommen hier dazu.
- create-app React-Vorlage nach Neubau: 30/30. Screenshot-Vergleich: wie bei A1 erst ab der ersten Referenz.

### A3 · adopted-style-sheets 1.3

**Repository:** `deleonio/adopted-style-sheets`. POC liegt auf Branch `claude/determined-ride-7hddp7`
(Commit `f53e0db`: `src/theming.ts`, `src/lib/theme-store.ts`, `src/lib/register.ts`, `src/lib/style-sheet.ts`,
`src/lib/window.ts`, `tests/lazy-styles.test.ts`).

**Schritte:**

0. **Ohne Breaking Change:** `THEMES` hält weiter das verkettete CSS als String (der POC tut das bereits;
   Fragmente in `THEME_SHEETS`, Loader in `THEME_LOADERS`). Ein Test prüft, dass ein mit 1.3 registriertes Theme
   von einer 1.2-Kopie (wie in KoliBri gebündelt) unverändert gelesen wird.
1. POC reviewen und härten: Typen `StyleValue`/`LazyStyle`/`Style`, `THEME_SHEETS`, `THEME_LOADERS`,
   `preloadThemeStyles`, Fehlerpfad (fehlschlagender Loader darf das Styling nicht blockieren).
2. Fehlerpfad-Test um die Sichtbarkeit ergänzen (happy-dom setzt `visibility` per `setProperty(…, null)` nicht
   zurück; ggf. im Browser-POC prüfen).
3. README: neue API, Beispiel Fragment-Liste und Lazy-Loader. Nebenbefund der Studie: README zeigt
   `import { createTheme }`, `src/index.ts` exportiert es nicht – korrigieren.
4. Kosten prüfen: +1.344 B roh / +435 B gzip im Lib-Bundle (Studie).

**Abnahme:** `pnpm lint`, `pnpm test`, `pnpm build`, knip grün; Kompatibilitätstest grün; Release 1.3.0 (Minor).

**Stand 13.12.2026 (Branch `claude/determined-ride-7hddp7`):** umgesetzt bis auf das Release.

- Befund beim Härten: KoliBri ersetzt `STORE.A11yUi` durch ein geteiltes Objekt (`globalThis.KoliBriGlobals.themes`,
  gelesen in `@public-ui/hydrate` 5.0.0-beta.7). Stammt es von einer älteren Kopie, fehlten `THEME_SHEETS` und
  `THEME_LOADERS`, und der POC wäre mit einem `TypeError` abgebrochen. Jetzt legt `theme-store.ts` sie bei Bedarf an.
- Ändert eine ältere Kopie einen Schlüssel direkt in `THEMES` (z. B. per `append`), gilt deren verketteter String
  statt der veralteten Fragmente.
- Je Fix ein Test in `tests/lazy-styles.test.ts`; beide schlagen ohne den Fix fehl (geprüft).
- `createTheme` wird aus dem Paket exportiert (README zeigte den Import schon); README-Abschnitt „Fragment lists and
  lazy styles“.
- Kosten gemessen: `dist/index.mjs` 10.822 → 12.153 B roh (+1.331), 4.321 → 4.775 B gzip (+454).
- Schritt 2 im Browser geprüft (Chromium, gebautes `dist/index.mjs`, 13.12.2026): Nach fehlgeschlagenem Loader ist die
  Komponente sichtbar (`visibility: visible`, `data-themed` gesetzt, nur PROPERTIES/GLOBAL adoptiert), der Fehler steht
  als `log.error` in der Konsole.
- Version: Der Auftraggeber entschied am 13.12.2026, weitere Release-Kandidaten statt 1.2.0/1.3.0 herauszugeben.
  Mit PR #29 (1.2.0-rc.4) zusätzlich: ein Speicher für alle Kopien der Bibliothek auf `globalThis.A11yUi`
  (`adoptStore`) und eine Warnung je nicht registriertem Theme. Wirksam für KoliBri erst, wenn KoliBri rc.4 bündelt
  (A4, public-ui).

### A4 · KoliBri mit adopted-style-sheets 1.3, Fink-Theme als Fragment-Listen

**Repositories:** `public-ui/kolibri` (nur Dependency-Update, keine Code- oder Feature-Änderung; Repository ist in der
Studien-Session nicht freigegeben, ggf. als PR an das KoliBri-Team), danach `fink-design-system/component-library`.

**Befund:** KoliBri bündelt adopted-style-sheets (`@public-ui/components` 5.0.0-beta.7, `dist/esm/index-*.js`) und
stylt die 50 KoliBri-Komponenten (auch als `fink-*`) mit dieser Kopie. Die Adoptions-Logik für Fragment-Listen und
Lazy-Loader liegt im POC vollständig in adopted-style-sheets (`src/lib/style-sheet.ts`, `src/lib/theme-store.ts`).
Das Versions-Update reicht also, KoliBri-Code ändert sich nicht.

**Schritte:**

1. `public-ui/kolibri`: adopted-style-sheets auf 1.3 heben, Release.
2. `@fink-ui/components` auf adopted-style-sheets 1.3 und die neue KoliBri-Version heben.
3. Im Theme-Build Form A (Fragment-Listen statt Verkettung) für alle 97 `FINK-*`-Schlüssel erzeugen; gleiche
   Fragmente werden als ein gemeinsames `CSSStyleSheet` adoptiert.

**Bis zum KoliBri-Release:** Fragment-Listen nur für die 47 Fink-eigenen Komponenten (über Finks Kopie); Schlüssel der
KoliBri-Komponenten bleiben Strings, weil KoliBris Kopie (1.2) nur `THEMES` liest.

**Abnahme:** Browser-POC (`poc/browser`) gegen die neue Lib: geparstes CSS −54 … −74 % gegenüber heute; Snapshots
unverändert.

**Stand 15.12.2026:** Schritt 1 in KoliBri `develop` gemergt (12:20 UTC, Merge-Commit `a561036`): Issue
public-ui/kolibri#11859 geschlossen, PR public-ui/kolibri#11860 hebt adopted-style-sheets 1.2.0-rc.3 → 1.2.0-rc.9 (statt
„1.3“, Entscheidung RC-Linie). KoliBri-Code unverändert. Gemessen: Chunk mit der Bibliothek (`dist/esm/index-*.js`)
21.907 → 23.611 B roh, 7.239 → 7.822 B gzip (+583); `pnpm test:unit` 4.836 Tests und 1.195 Snapshots grün, kein Snapshot
geändert; CI (build, e2e, Visual-Tests aller Themes) grün. Die CI scheiterte zuerst an `pnpm ci`: pnpm 12 installiert
Versionen erst 24 h nach Veröffentlichung (eingebauter Standard `minimumReleaseAge` 1440 min, in KoliBri nicht
konfiguriert); Neustart nach Ablauf genügte, ohne Ausnahme in `pnpm-workspace.yaml`. Offen: KoliBri-Release mit rc.9;
danach Schritte 2 und 3.

**Messung 15.12.2026 (lokal, Chromium; KoliBri-Branch mit rc.9, Fink-Theme 0.5.4, 46 `KOL-*`-Schlüssel als Strings
bzw. als Fragment-Listen; Metrik: CSS-Text aller eindeutigen adoptierten Sheets je Seite):** Theme-CSS S1 −0,2 %,
S2 −26,8 %, S3 −19,6 %, S4 −24,3 %, S5 −37,7 % (499.100 → 310.753 B); gesamt inkl. Komponenten-Basis −0,1 … −19,1 %.
Rendering gleich (0 Abweichungen, 1.089 Elemente, 18 Eigenschaften). Gegenprobe mit 5.0.0-beta.7 (rc.3): Fragment-Listen
greifen nicht (Theme-CSS nur 38.693 B, 63–345 Elemente je Szenario anders). Die Studienzahl −54 … −74 % enthielt den
Icon-Split (A1), der in Fink schon umgesetzt ist; für A4 allein gelten die Werte oben. Die `FINK-*`-Schlüssel der
eigenen Komponenten (über `applyFinkTheme`) sind nicht enthalten.

**Stand 15.12.2026: Schritte 2 und 3 umgesetzt** (KoliBri 5.0.0-beta.8 seit 13:18 UTC auf npm, mit rc.9):

- component-library PR #57: `@public-ui/*` auf 5.0.0-beta.8, adopted-style-sheets in components, hydrate und
  theme-default auf 1.2.0-rc.9 (wie KoliBri), `@public-ui/react-v19` → `@public-ui/react`, Tabellen-Patch in der
  korrigierten Fassung (public-ui/kolibri#11858).
- PR #58: `fragment-dedup.mjs` gibt die 45 `KOL-*`-Schlüssel als Fragment-Listen aus (16 gemeinsame Fragmente ab 1 KB,
  bis zu 18 Komponenten je Fragment); die Fink-Overrides hängen als letztes Fragment an. Gemessen wie oben, jetzt mit dem
  Build statt der Nachbildung: Theme-CSS S1 −0,1 %, S2 −26,8 %, S3 −19,6 %, S4 −24,7 %, S5 −38,3 % (499.100 → 308.159 B),
  gesamt −0,0 … −19,3 %; 0 Abweichungen (1.089 Elemente, 18 Eigenschaften). Theme-Chunk 37,7 → 37,9 KB gzip (0.6.1: 38,0 KB, Budget 38 KB).
- Release 0.6.0 (PR #59); 0.6.1 (PR #60) behebt einen Typfehler mit KoliBri-Themes ab beta.8, deren Theme-Map auch
  Lade-Funktionen erlaubt (fiel beim Anheben der Website auf: `base: BWSt`, `DesyV11`, `KERN_V2`).
- Website (fink-design-system.github.io PR #44) auf 0.6.1.

Abweichend von Schritt 3: Die `FINK-*`-Schlüssel der eigenen Komponenten bleiben je ein Sheet über `applyFinkTheme`
(PROPERTIES und GLOBAL teilen sich dort schon alle eigenen Komponenten); Fragment-Listen dafür sind nicht umgesetzt, ihr
Nutzen ist nicht gemessen.

### A5 · Build-Teilmenge als Opt-in

**Repository:** `fink-design-system/component-library`.

**Schritte:**

1. Abhängigkeitsgraph Fink-Komponente → KoliBri-Theme-Schlüssel aus den Quellen generieren (z. B. `fink-tag-input` →
   `KOL-INPUT-TEXT`; `fink-chip` rendert `fink-input-checkbox`, `fink-empty-state` rendert `fink-heading` und
   `fink-icon` – in der Studie beobachtet).
2. API für die Komponentenliste (Loader-Option oder Bundler-Plugin, das `fink-*`/`Fink*`-Nutzung findet); alle
   übrigen Schlüssel als Lazy-Loader registrieren, damit nichts ungestylt bleibt. Setzt A4 (KoliBri mit 1.3) voraus,
   sonst kennt KoliBris Kopie keine Lazy-Loader.
3. `packages/create-app`-Vorlagen mit vorbelegter Liste.

**Abnahme:** E2E der Vorlagen ohne Konsolenfehler, Screenshot-Gleichheit, Größen je Szenario aus `poc/measure.mjs`.

---

## Spur B – SSR ohne Shadow DOM (Variante TS)

Zielbild: Server rendert alle Komponenten ohne Shadow Root und ohne `<style>` je Komponente; ein globales, minifiziertes
CSS mit Source-Map aus dem Paket stylt alle Instanzen; die Hydration hängt Shadow Roots an. Kapselung je Komponente:

```css
@layer kol-component {
	@scope (fink-button) to ([s-id] > *, [s-sn]) {
		:scope { … }        /* war :host */
		.kol-button__text { … }
	}
}
```

`s-id` setzt Stencil-SSR an jeden Host, `s-sn` an umgehängte Slot-Inhalte. Grenze ist der **Inhalt** verschachtelter
Hosts (`[s-id] > *`), nicht der Host selbst (gemessen: `fink-empty-state` stylt seine `fink-heading`).

### B1 · Fink-Komponenten an den Theme-Mechanismus anschließen (Spur A und B)

**Repository:** `fink-design-system/component-library`: `packages/components/src/components/*/*.css` (47 Dateien),
`packages/theme-default/src` (Theme-Schlüssel), `packages/components/src/global/script.ts` (Registrierung).

**Entscheidung E1:** Kein eigener Layer. Das Fink-Theme leitet `@public-ui/theme-default` ab, erweitert es und deckt
alle 97 Tags ab: 50 KoliBri-Komponenten (1:1 nachgenutzt), gemischte Fink-Komponenten mit eingebetteten
KoliBri-Komponenten und reine Fink-Komponenten. Alle bespielen dieselben Layer.

**Ausgangslage (gemessen):** Die Fink-Theme-Map hat nur `GLOBAL` und 46 `KOL-*`-Schlüssel, keinen `FINK-*`-Schlüssel.
Die Shadow Roots der Fink-Komponenten enthalten nur ihr eigenes Sheet (ohne Layer, kein KoliBri-Theme). Basis und
Theming stecken ungetrennt in einer CSS-Datei je Komponente: 636 Regeln, davon 582 auf oberster Ebene, dazu 14
`@media`, 10 `@container`, 5 `@keyframes`. Ohne Theme-Schlüssel sind auch `kol-avatar`, `kol-icon`, `kol-image`,
`kol-spin`.

**Schritte:**

1. Je Fink-Komponente das CSS aufteilen: Basis (Layout, Struktur, Zustände) in `@layer kol-component` (bzw.
   `kol-a11y`/`kol-global`, wo KoliBri dieselben Regeln dort führt) mit der Layer-Reihenfolge-Deklaration wie bei
   KoliBri vorneweg; Theme-Anteil (Farben, Typografie, Abstände aus `--fink-*`-Tokens) als Schlüssel `FINK-<NAME>` in
   `packages/theme-default/src` in `@layer kol-theme-component`.
2. Regeln, die eine **eingebettete** KoliBri-Komponente stylen (z. B. `fink-empty-state` → `.heading` auf
   `fink-heading`), gehören zum Theme-Anteil (`kol-theme-component`). Gemessen: in `kol-component` verliert die Regel
   im globalen Bundle gegen die Host-Regel aus `kol-theme-global` (16 statt 20 px), in `kol-theme-component` 0
   Abweichungen.
3. Fink-Komponenten registrieren sich wie KoliBri-Komponenten bei adopted-style-sheets (Theme-Adoption beim
   Hydrieren, `transformTagName` beachten). Damit greift `GLOBAL` auch in ihren Shadow Roots (Fokus, Überschriften,
   Schriften) und das Verstecken bis zum Styling.
4. Theme-Schlüssel für `kol-avatar`, `kol-icon`, `kol-image`, `kol-spin` prüfen (fehlen heute).
5. Lint-Skript, das ungelayerte Regeln in Komponenten-CSS meldet (analog `packages/theme-default/scripts/lint-styles.mjs`).
6. Größe messen: Theme-Anteil der Fink-Komponenten zählt ab jetzt zur Theme-Größe aus Spur A (heute nicht gemessen,
   ergibt sich erst aus der Aufteilung); Budget aus A2 entsprechend anpassen.

**Abnahme:**

- Sichtbare Änderungen der SPA (durch `GLOBAL` in Fink-Shadow-Roots) über die Theme-Snapshots
  (`pnpm --filter @fink-ui/theme-default test`) und die Komponenten-Tests (`pnpm --filter @fink-ui/components test`) bewusst
  abnehmen.
- Lint-Skript meldet 0 ungelayerte Regeln.
- SSR-Prüfstand (`poc/ssr-bundle-tag.mjs` mit `FINK_LAYER`/aus den neuen Quellen): keine zusätzlichen Abweichungen.

**Stand 13.12.2026 (component-library, PR #40, Release 0.4.0):** Stufe 1 umgesetzt (Schritt 5 und die Layer-Hälfte von
Schritt 1).

- Alle 47 Komponenten-CSS beginnen mit KoliBris Layer-Reihenfolge (`kol-a11y, kol-global, kol-component,
kol-theme-global, kol-theme-component, kol-forced-colors, kol-theme-forced-colors`) und stehen vollständig in
  `@layer kol-component`. Theme-Regeln unter `FINK-*` (`kol-theme-component`) setzen sich damit durch; vorher gewann
  jede ungelayerte Komponentenregel.
- Neutralität: Im Shadow Root konkurriert nichts Ungelayertes (PROPERTIES setzt nur Tokens; keine lokale Custom
  Property heißt wie ein Token; `!important` nur in `image-list` und `splitter`, ohne Gegenspieler). Gemessen in der
  React-Vorlage: 0 Abweichungen in 894 berechneten Styles (48 `fink-*`-Hosts, hell und dunkel, 30 Eigenschaften).
- `packages/components/scripts/layers.test.mjs` meldet ungelayerte Regeln und eine fehlende Reihenfolge (schlägt ohne
  die Änderung fehl).
- Schritt 2 umgesetzt (14.12.2026, PR #42): Regeln für eingebettete Komponenten-Hosts stehen in
  `kol-theme-component` (32 Regeln in 12 Komponenten, erkannt über `class` auf `<fink-*>`/`<kol-*>` im TSX). SPA
  unverändert (Prüfseite, 340 Elemente, 0 Abweichungen); im SSR-Prüfstand 60 → 38 Abweichungen auf dieser Seite (Rest:
  B6).
- Korrektur (14.12.2026, Vorgabe Auftraggeber, component-library PR #43): Theme-Layer gehören nur ins Theme-Paket,
  Basis- und Komponenten-Layer nur nach `@fink-ui/components`. Die 32 Regeln stehen nur noch als Theme-Schlüssel
  `FINK-<TAG>` (12 Schlüssel, `packages/theme-default/src/embedded-hosts.ts`) in `kol-theme-component`, nicht mehr im
  Komponenten-CSS. `layers.test.mjs` meldet jeden `kol-theme-*`-Block im Komponenten-CSS, `themes.test.mjs` jede dieser
  Regeln, die zusätzlich dort steht. Prüfstand unverändert, Bundle −2,6 KB min.
- Schritt 4 geprüft (14.12.2026): Auch `@public-ui/theme-default` hat keine Schlüssel für `kol-avatar`, `kol-icon`,
  `kol-image`, `kol-spin` (46 von 50 KoliBri-Tags); die Komponenten kommen mit ihrem Basis-CSS aus. Kein Handlungsbedarf.
- Schritt 1 und 6 umgesetzt (14.12.2026, component-library): Farben, Typografie, Rahmen, Radien und Schatten der 47
  Komponenten (664 von 1.931 Deklarationen) stehen als `FINK-<TAG>` (43 Schlüssel,
  `packages/theme-default/src/component-themes.ts`) in `kol-theme-component`. Aufgeteilt nach Eigenschafts-Familien: Shorthand und Longhands (z. B.
  `font`, `font-size`, `line-height`) liegen je Komponente ganz auf einer Seite, so bleibt die Kaskade unter den eigenen
  Regeln gleich; eigene Custom Properties, `!important` und `@keyframes` bleiben in der Komponente. Client vorher/nachher:
  119 Proben, 21 Eigenschaften, 0 Abweichungen; SSR-Prüfstand weiter grün (Chromium, Firefox). Größe: Komponenten-CSS
  25,5 → 18,5 KB gzip (je Komponente), Theme-Chunk +4,1 KB gzip (Budget 34 → 38 KB), SSR-Bundle 374,6 → 379,2 KB min /
  41,8 → 42,95 KB gzip. Test `layers.test.mjs`: kein Theme-Anteil im Komponenten-CSS.
- Veröffentlicht mit component-library 0.5.0 (14.12.2026). Vorher behoben (component-library#47): `buildFinkTheme`
  legte die `FINK-*`-Schlüssel nur bei `base: 'fink'` bei. Bei Themes mit `base: 'kolibri'` oder einem fremden
  KoliBri-Theme (fast alle Marken-Themes der Website) hätten die Fink-Komponenten sonst Farben und Typografie verloren.
  Jetzt bekommt jede Grundlage sie (Amsterdam: 43 von 43 Schlüsseln, ohne Fix 0).
- Schritt 3 umgesetzt (15.12.2026, component-library PR #55, Release 0.5.4, Vorher/Nachher vom Auftraggeber
  abgenommen): Fink-Komponenten bekommen je Shadow Root PROPERTIES, `GLOBAL` und `FINK-<TAG>` wie KoliBris, im Browser
  (`applyFinkTheme`), in `@fink-ui/hydrate` und im SSR-Bundle; bis zum Registrieren des Themes bleiben sie versteckt
  (nicht bei Server-Rendering). Nebenbei behoben: Stencil hängt das Komponenten-CSS erst beim ersten Rendern an, das
  Theme legte vorher die Layer-Reihenfolge fest (`kol-theme-*` unter `kol-component`); jetzt steht die Reihenfolge vorn.
  Gefunden mit B6 (`fink-calendar`). Sichtbar (Chromium, 96 Proben, 22 Eigenschaften): Theme-Schrift statt
  Browser-Standard in 6 Komponenten (26 Werte), Höhe +2/+4 px in `fink-grid`/`fink-stack` (6), Deckkraft deaktivierter
  Elemente aus `GLOBAL` in `fink-calendar` 0,6 → 0,5 (12) und `fink-transfer-list` 1 → 0,5 (1). SSR-Bundle 346.957 →
  355.055 B min (+2,3 %), 41.570 → 42.674 B gzip (+2,7 %); B6 in Chromium, Firefox und WebKit ohne Abweichung.

### B2 · Layer-Reihenfolge im Dokument absichern

**Repository:** `fink-design-system/component-library` (`packages/theme-default/scripts/icon-fonts.mjs`,
`sync-icon-fonts.mjs`, `packages/components/src/global/fink.css`).

**Befund:** `fink.css` → `fonts.css` → `icon-fonts.css` → `kolicons/style.css` deklariert `@layer kol-component` auf
Dokumentebene. Lädt das vor dem Bundle, steht `kol-component` ganz unten (gemessen: 11 bzw. 4 Abweichungen).
lightningcss entfernt außerdem die vorangestellte Reihenfolge beim Minifizieren.

**Schritte:**

1. `kolicons/style.css` beim Kopieren (`sync-icon-fonts.mjs`) ohne `@layer` ausliefern **oder** eine Datei
   `layer-order.css` mit der vollständigen Reihenfolge erzeugen, die als **erstes** CSS eingebunden wird; README.
2. Im Bundle-Generator (B3) die Reihenfolge nach dem Minifizieren wieder voranstellen (POC macht das).

**Abnahme:** `ORDER_FIRST=0` im Prüfstand darf keinen Unterschied mehr machen, oder die Doku verlangt die Datei
ausdrücklich als erstes CSS; Check: Layer-Baum im Browser (`CSS.getLayersForNode`) zeigt `kol-a11y` zuerst.

**Stand 13.12.2026 (component-library, PR #40, Release 0.4.0):** Schritt 1 umgesetzt, anders als geplant.

- `fink.css` lädt im Dokument nur noch `assets/icon-fonts/fonts.css`: die `@font-face`-Regeln der drei Icon-Fonts
  (3,8 KB statt 114 KB Icon-CSS in fünf verketteten Requests), ohne `@layer`. Die Klassen bringt das Theme in jeden
  Shadow Root.
- Für Icons im Light DOM bleibt `assets/icon-fonts/icon-fonts.css`; die Kolicons-Kopie darin steht ohne
  `@layer kol-component`.
- Nebenbei: Die Codicons-Kopie enthält nur noch CSS und Schrift (Assets 3,8 → 1,8 MB).
- Test in `packages/theme-default/scripts/themes.test.mjs`. Schritt 2 folgt mit B3.

### B3 · Generator `theme-ssr.min.css`

**Repositories (E3):** Generator in `deleonio/adopted-style-sheets` als eigener Einstieg (z. B.
`adopted-style-sheets/ssr-bundle`, Build-Abhängigkeiten wie postcss/lightningcss als optionale Peers, damit die
Laufzeit-Bibliothek nicht wächst; additiv). Aufruf im Build von `@fink-ui/theme-default`; Ausgabe
`dist/theme-ssr.min.css` + `.map` im Theme-Paket.

**Eingaben:** `poc/ssr-extract-base.mjs` (Basis-CSS je Tag aus dem Stencil-ESM-Build, `const xxxCss = () => \`…\``),
`poc/ssr-bundle-tag.mjs`(Generator TS),`poc/lib/css-rules.mjs` (Icon-Filter wie A1).

**Schritte:**

1. Basis-CSS aus `@fink-ui/components` (47 Fink-Komponenten) und `@public-ui/components` (50 KoliBri-Komponenten,
   Tag-Präfix auf `fink` umgeschrieben) lesen, aus `dist/collection` bzw. Quellen statt aus dem ESM-Build parsen.
2. Generator portieren: Blöcke je Layer gruppieren, identische Blöcke einmal mit `@scope (:is(…))`, Zyklen je Tag
   privat; `:host` → `:scope`, `:host(X)` → `:scope:is(X)`, `::slotted(X)` → `:is(X)[s-sn]` in eigenem `@scope`
   ohne `[s-sn]`-Grenze; `@font-face`/`@keyframes` nach oben.
3. Parameter: Tag-Präfix (`kol`/`fink`); Font Awesome als eigene Zusatzdatei `theme-ssr-fontawesome.min.css`
   (E4, passend zu A1).
4. Asset-URLs umschreiben (Icon-Fonts relativ zum Bundle; im POC lieferte `kolicons` sonst 404).
5. lightningcss mit Browser-Zielen (`targets` aus Browserslist) statt ohne Ziele; Source-Map ausgeben; Reihenfolge
   voranstellen (B2); Ausgabe `dist/theme-ssr.min.css` + `.map` in `@fink-ui/theme-default`, im `exports`-Feld freigeben.

**Abnahme:** Größe ≈ 534 KB min / 42,9 KB gzip (Stufe 1, Präfix `fink`); Prüfstand der Studie gegen das generierte
Bundle: 10-Komponenten-Seite 0 Abweichungen, 18-Komponenten-Seite nur `kol-tabs` (bis B5).

**Stand 14.12.2026 (adopted-style-sheets 1.2.0-rc.6, component-library PR #42):** umgesetzt.

- Einstieg `adopted-style-sheets/ssr-bundle` (`src/ssr-bundle.ts`):
  `createSsrBundle({ sheets, layerOrder, targets, rewriteUrl })` nimmt je Tag die Sheets in Adoptionsreihenfolge und
  gibt CSS, Source Map und Kennzahlen zurück. Reine Funktion ohne Dateisystem; `postcss` und `lightningcss` sind
  optionale Peers, die Laufzeit-Bibliothek wächst nicht (`dist/index.mjs` unverändert).
- Parität: Mit den Eingaben der Studie (Stufe 1, Präfix `fink`) ist die Ausgabe byte-gleich zu `poc/ssr-bundle-tag.mjs`
  (547.151 B = 534,3 KB min, 165 Blöcke, 147 privat, 272 `@scope`, 0 unübersetzte `:host`/`::slotted`).
- Den Tag-Präfix legt der Aufrufer fest (Tag-Namen in `sheets`), ebenso die Asset-URLs (`rewriteUrl`) und die
  Browser-Ziele (`targets`). Test: `tests/ssr-bundle.test.ts`.
- 1.2.0-rc.6 (14.12.2026, B7 Hebel 1 teilweise vorgezogen): Ein Reihenfolge-Zyklus machte bisher alle nachgelagerten
  Blöcke aller Tags privat. Jetzt werden die Listen je Layer zusammengeführt; ein Zyklus kostet nur eine Kopie des
  kleinsten wartenden Blocks. Eingaben der Studie: 547.151 → 453.847 B (−17 %), Kopien 147 → 1. Aktuelles Fink-Theme
  (0.4.0, 97 Tags): 821,9 → 493,8 KB min, 54,3 → 41,8 KB gzip, Kopien 315 → 9.
- Theme-Build (`packages/theme-default/scripts/build-ssr.mjs`): liest KoliBri aus `@public-ui/components`
  (`dist/collection`, 50 Tags, als `fink-*`) und Fink aus den Quellen (`dist/docs.json` + `styleUrl`, 47 Tags), dazu die
  Theme-Map von `FINK`. Ausgabe `dist/theme-ssr.min.css` (+ `.map`) 494,6 KB min / 42,2 KB gzip und
  `dist/theme-ssr-fontawesome.min.css` 86,2 KB min / 18,9 KB gzip; Asset-URLs (`kolicons`) zeigen auf
  `../assets/icon-fonts/` (vorher 404). Generator als Build-Alias `adopted-style-sheets-ssr`, damit KoliBris exakter
  Peer auf rc.3 unberührt bleibt.
- Abnahme mit dem Prüfstand der Studie, nachgebaut mit den aktuellen Paketen (A = Light-DOM-SSR + Bundle, B = Client):
  10 Komponenten 0 Abweichungen (98 Elemente); 18 Komponenten nur `fink-tabs` (B5). Vorher zusätzlich
  `fink-empty-state` → `fink-heading` 16 statt 20 px, behoben mit B1 Schritt 2.
- `targets` geprüft und verworfen (lightningcss 1.33, Bundle 494,6 KB / 42,2 KB gzip): `defaults` 496,3 / 42,3 KB und
  schreibt alle 48 `light-dark()` um; `last 2 versions and not dead` 494,0 / 42,1 KB. Kein Gewinn, daher ohne Ziele.
- Prüfstand als CI-Test: umgesetzt mit B6 (`ssr-fidelity.test.mjs` im `test`-Skript des Theme-Pakets).

### B4 · Neues Paket `@fink-ui/hydrate`: alle 97 Komponenten als Light-DOM-Fragment

**Repository:** `fink-design-system/component-library`, neues Paket `packages/hydrate` (`@fink-ui/hydrate`). Löst
`packages/components/ssr/index.mjs` und `scripts/build-ssr.mjs` ab. Nutzt `@public-ui/hydrate` unverändert.

**Befund:** Fink rendert heute `'declarative-shadow-dom'` und KoliBri über `hydrate.setTagTransformer(transformTagName)`
als `fink-*`. Alles, was die Light-DOM-Option braucht, bietet `@public-ui/hydrate` schon als Option an.

**Messung (Stand der Studie, `@public-ui/hydrate` 5.0.0-beta.7, Stencil 4.45.6):** `renderToString` mit
`fullDocument: false` und `serializeShadowRoot: 'scoped'` liefert für `<kol-button>`, `<kol-badge>`, `<kol-button>` und
mit `setTagTransformer` für `<fink-button>`, `<fink-tabs>` jeweils das Fragment ohne `<html>`/`<head>`, mit 0
`<style>`-Tags und ohne `shadowrootmode`. Stencil schreibt die Komponenten-Styles nur in den `<head>`, den es im
Fragment-Modus nicht ausgibt. Entfernen der Style-Tags ist damit nur für ganze Dokumente nötig.

**Schritte:**

1. Option `lightDom: true` (E2): setzt `fullDocument: false` und `serializeShadowRoot: 'scoped'`; wird trotzdem ein
   ganzes Dokument gerendert, entfernt sie alle `<style sty-id>`.
2. `@fink-ui/hydrate` kapselt beide Durchläufe (Fink-Hydrate aus `@fink-ui/components`, dann `@public-ui/hydrate`
   mit `setTagTransformer`) je Fragment mit der Option;
   `data-theme-mode="ssr"` beibehalten, damit KoliBri vorgerenderte Komponenten nicht bis zum Theming versteckt.
3. Doku: Die Seite bindet das Theme-Bundle einmal statisch als erstes Stylesheet im `<head>` ein (Layer-Reihenfolge).
4. Mehrere Fragmente auf einer Seite prüfen: Jeder `renderToString`-Aufruf zählt `s-id`/`c-id` ab 1. Prüfen, ob die
   Client-Hydration bei doppelten IDs aus verschiedenen Fragmenten korrekt zuordnet; sonst ID-Präfix je Fragment.
5. Client: Hydration hängt Shadow Roots an und adoptiert das Theme wie heute.

**Abnahme:** Fragmente ohne `<style>` und Shadow Root; zwei Fragmente mit gleichen Komponenten auf einer Seite
hydrieren fehlerfrei; Prüfstand 0 Abweichungen (außer B5); keine Konsolenfehler nach der Hydration.

**Stand 14.12.2026 (component-library PR #42):** umgesetzt.

- `renderToString(html, { lightDom: true })` setzt in beiden Durchläufen `serializeShadowRoot: 'scoped'`, parkt keine
  Shadow Roots, entfernt KoliBris vorläufiges `visibility: hidden` und alle `<style sty-id>`; `fullDocument: false`
  rendert Fragmente.
- Prüfstand (18 Komponenten, A = `lightDom` + Bundle, B = Client): 2 Abweichungen statt 23 (beide Slot-Artefakte im
  Vergleich), 0 Shadow Roots, 0 `<style>`, 0 Konsolenfehler.
- Schritt 4 gemessen: Im selben Prozess zählen `s-id` und Herkunfts-IDs (`0.N`) weiter, die Fragmente sind eindeutig.
  Aus getrennten Prozessen haben sie gleiche IDs; die Hydration legte dann die Tab-Inhalte des ersten Fragments in das
  zweite (erstes Panel leer, 0 Konsolenfehler). Neue Option `idOffset` verschiebt alle IDs eines Fragments (Host-ID 0
  bleibt); damit hydrieren beide Fragmente korrekt.
- Tests in `packages/hydrate/index.test.mjs`: `lightDom` ohne Shadow Root/`<style>` mit Tab-Inhalten im Panel;
  `idOffset` (alle IDs im Bereich).

### B5 · Benannte Slots im Light-DOM-SSR

**Repository:** `fink-design-system/component-library` (`@fink-ui/hydrate`); der Fix im KoliBri-Template folgt in K2.

**Befund:** In `kol-tabs` bleiben `<p slot="tab-0">` im Light-DOM-SSR mit `hidden` am Host stehen statt ins Panel
umgehängt zu werden; ohne JS ist der Tab-Inhalt unsichtbar (21 Abweichungen, davon 4 nach Ausblenden der Slot-Knoten:
Höhen).

**Ursache (gelesen in `@public-ui/hydrate` 5.0.0-beta.7):** KoliBri baut die Panels per DOM-API
(`refreshTabPanels`), jedes mit `<slot name="tabpanel-slot-i">`, und setzt `host.children[i].slot` nur, wenn
`typeof HTMLCollection !== 'undefined'`. Stencils mock-doc kennt `HTMLCollection` nicht; deshalb bleibt
`slot="tab-i"`, Stencil setzt `hidden`, und der `<slot>` im Light DOM zeigt nichts an.

**Prüfung (E5, `poc/ssr-tabs.mjs`, Chromium):** Mit der Nachbearbeitung ist vor der Hydration der Inhalt des aktiven
Tabs sichtbar, der zweite verborgen (Panel `hidden`); Screenshot vor und nach der Hydration gleich. Nach der Hydration
holt Stencil beide Inhalte an den Host zurück (`assignedSlot` = `tabpanel-slot-i`), der Tab-Wechsel funktioniert, 0
Konsolenfehler, keine doppelten Knoten. Ohne Nachbearbeitung ist der Inhalt vor der Hydration unsichtbar.

**Schritte:**

1. Nachbearbeitung `relocateTabPanels` aus `poc/ssr-tabs.mjs` nach `@fink-ui/hydrate` übernehmen (läuft nach dem
   KoliBri-Durchlauf auf dem Fragment).
2. Zuordnung wie KoliBri über die Reihenfolge der Kinder; Fälle mit weniger Inhalten als Tabs abdecken.
3. Alle Komponenten mit Panels per DOM-API oder benannten Slots prüfen (B6 findet sie), gleiches Muster anwenden.

**Abnahme:** `fink-tabs` 0 Abweichungen im Prüfstand; Test wie `poc/ssr-tabs.mjs` (vorher sichtbar, nach Hydration
Tab-Wechsel, 0 Konsolenfehler) in der CI.

**Stand 14.12.2026 (component-library PR #42):** Schritte 1–2 umgesetzt, Schritt 3 mit B6.

- `relocateTabPanels` in `@fink-ui/hydrate` (nur mit `lightDom`): Inhalte erkennt es an der `c-id`, die nicht mit der
  `s-id` des Hosts beginnt; Zuordnung über die Reihenfolge, Inhalte ohne Panel bleiben stehen.
- Chromium: ohne JS Inhalt 1 sichtbar, Inhalt 2 verborgen; nach Hydration Shadow Root, Inhalte in
  `tabpanel-slot-0/1`; nach Klick auf Tab 2 umgekehrt; 3 Absätze vorher und nachher (keine Duplikate), 0
  Konsolenfehler. Im Prüfstand mit 18 Komponenten keine `fink-tabs`-Abweichung mehr.
- CI: Node-Test mit dem gerenderten HTML; der Browser-Test folgt mit B6.

### B6 · Treue-Prüfstand für alle 97 Komponenten

**Repository:** `fink-design-system/component-library`, Playwright-Test (z. B. `packages/components/tests/ssr-fidelity.spec.mjs`).

**Eingaben:** `poc/ssr-compare.mjs` (Seiten A/B), `poc/ssr-diff.mjs` (21 berechnete Eigenschaften je Element,
Slot-Inhalte ausgenommen), `poc/ssr-slot.mjs`. Props je Komponente aus `dist/docs.json` (Fink) und den KoliBri-Samples
(KoliBri-MCP `sample/<komponente>/basic`).

**Schritte:**

1. Je Komponente ein Beispiel mit Pflicht-Props; Komponenten mit Zustand (Dialog offen, Tabs) mit dokumentierter
   Einschränkung (`::backdrop` erst nach Hydration).
2. Vergleich je Komponente statt über die ganze Seite (robuster als der Index-Abgleich im POC).
3. In die CI (`.github/workflows/ci.yml`) mit Chromium; Firefox und Safari als zweiter Schritt.

**Abnahme:** 0 Abweichungen oder je Ausnahme ein Eintrag mit Ursache; CI grün.

**Stand 14.12.2026 (adopted-style-sheets 1.2.0-rc.7, component-library):** umgesetzt mit Chromium und Firefox; WebKit nachgeprüft (siehe unten).

- Test `packages/theme-default/scripts/ssr-fidelity/ssr-fidelity.test.mjs` im `test`-Skript des Theme-Pakets (läuft in
  der CI im Job `ci` mit Chromium, ca. 6 s). 96 Proben (`samples.mjs`): die HTML-Beispiele des Website-Katalogs, ergänzt
  um 23 Komponenten mit Pflicht-Props; `fink-tree-item` steckt in `fink-tree`. Vergleich je Probe über den Pfad, Slots
  mit ihrem Inhalt an ihrer Stelle; A ohne Shadow Root, ohne `<style>`, beide ohne Konsolenfehler.
- Verlauf: 19 von 96 Proben mit 333 Abweichungen → 2 Proben mit 28. Behoben:
  - `@fink-ui/hydrate`: Props an eingebettete KoliBri-Komponenten gingen zwischen den Durchläufen verloren
    (`_hidelabel` statt `_hide-label`, Objekte nur als Property): Icon-Buttons mit sichtbarem Text (−174).
  - Token-Farben auf dem Server (`resolveColor` ohne CSS-Engine → Schwarz) für status, chip, avatar-group, task-list:
    Auflösung aus PROPERTIES des Themes (−74).
  - `kol-link` fest in KoliBris `QuoteFC`: im Hydrate ohne Tag-Transformer; umbenannt auf `fink-link` (−46).
  - Generator rc.7: projizierte Inhalte (`owner`), `::slotted` nur für eigene Slots (`slotHolder`), Host-Regeln als
    `:where(:scope)`, damit der äußere Kontext gewinnt wie im Shadow DOM.
  - Komponenten: `fink-panel` blendete Aktionen und Fußzeile immer aus (auch im Client; `slot:empty` ist bei Slots ohne
    Fallback immer wahr), ebenso die Brotkrumen von `fink-page-header`; `fink-carousel` zählte die Folien im SSR falsch.
  - Light DOM: Einrückung von `fink-tree-item` (KoliBri zählt Eltern-Elemente bis zum Baum).
- Ausnahmen (KoliBri, für K-Liste): `fink-table-stateful` (Datenzeilen erst im Browser; `<div>` der Statusmeldung in
  `<tbody>`, der HTML-Parser schiebt es vor die Tabelle), `fink-table-stateless` (dasselbe `<div>`).
- Hydrierung des SSR-HTML im Browser stichprobenartig (panel, image-list, menu, tabs): gleicher Text wie der Client,
  keine doppelten Knoten, 0 Fehler. Beide Durchläufe zählen IDs ab 1 (z. B. `c-id="1.0.0.0"` zweimal); die zwei
  Stencil-Laufzeiten stören sich dabei nicht.
- Bundle mit rc.7: 515,3 KB min / 44,6 KB gzip (vorher 494,6 / 42,2; +20,7 KB min für `:has`-Wurzeln, Besitzer-Klassen
  und die 12 `FINK-<TAG>`-Schlüssel).
- Firefox (`FIDELITY_BROWSER=firefox`, lokal; die CI bleibt bei Chromium): dieselben Ausnahmen, sonst 0 Abweichungen.
  Zwei Fehler im Test behoben: ein abgeschnittenes GIF als Testbild (Firefox zeigt den Alt-Text) und Lazy-Bilder
  außerhalb des Viewports, die Firefox nie lädt (jetzt vor dem Messen auf beiden Seiten geladen, auch im Shadow DOM).
- WebKit (`FIDELITY_BROWSER=webkit`, lokal mit Playwright 1.63 / WebKit 26.6, 14.12.2026, Stand component-library 0.5.0):
  dieselben Ausnahmen, sonst 0 Abweichungen (119 Proben). Nur Seite B (Client) hat Konsolenfehler: 404 für
  `kolicons.woff2/.woff/.ttf/.svg` relativ zur Seite. Ursache (K-Liste): Das Komponenten-CSS von
  `@public-ui/components` (z. B. `kol-alert`) enthält ein `@font-face` für `kolicons` mit relativer URL. Chromium und
  Firefox ignorieren `@font-face` im Shadow Root, WebKit lädt es. Das besteht schon mit 0.4.0. Die KoliBri-Icons
  erscheinen trotzdem (über das `@font-face` aus `fink.css` im Dokument; Screenshot der Vue-Vorlage in WebKit).
  Abgefangen in Fink (fink-design-system/component-library#51): `clean-dist.mjs` entfernt das `@font-face` aus dem
  gebündelten KoliBri-CSS (164 Stück); WebKit-Lauf danach ohne Ausnahme grün, je Build-Ausgabe 15,9 KB min, rund
  4,5 KB gzip weniger (Summe aller Chunks). Für die K-Liste bleibt: KoliBri sollte es im Komponenten-CSS nicht führen.
- Vorschlag für die K-Liste, `<div>` der Statusmeldung in `<tbody>` (lokal geprüft am Collection-Build von
  `@public-ui/components` 5.0.0-beta.7, `internal/functional-components/table-stateless/component.js`): den Loader vor
  die `<table>` in den Scroll-Container setzen und dort positionieren (`.kol-table__scroll-container:has(…--shown)`
  statt `.kol-table__body:has(…)`). Eine eigene `<tr>` im `<tbody>` wäre gültiges HTML, zählte aber als Tabellenzeile
  (Zeilenanzahl für Screenreader, Zebra-Muster).
- Ursache „Datenzeilen erst im Browser“ (`kol-table-stateful`): `watchData` berechnet `sortedData` per
  `setTimeout(this.updateSortedData)`; der erste Render (im SSR der einzige) sieht eine leere Liste. Vorschlag für die
  K-Liste: am Ende von `componentWillLoad` zusätzlich `sortedData` synchron setzen
  (`sortRows(this.data, this.sortData, this.disableSort)`, ohne Ereignis; das spätere `updateSortedData` meldet
  `sortChange` wie bisher).
- Beide Vorschläge lokal geprüft (14.12.2026, nichts in `public-ui/kolibri`): eingesetzt in den ESM-Build und die
  Collection von `@public-ui/components` 5.0.0-beta.7 sowie in `@public-ui/hydrate` 5.0.0-beta.7, Fink-Komponenten und
  Theme neu gebaut, B6 ohne Ausnahmen (`KNOWN` leer): Chromium, Firefox und WebKit je 0 Abweichungen. Danach Pakete
  wiederhergestellt. Offen für den KoliBri-PR: Der Loader deckt jetzt die ganze Tabelle samt Kopf ab statt nur
  `<tbody>` (sichtbare Änderung im Ladezustand); die Snapshots von KoliBri ändern sich.
- Entscheidung Auftraggeber (14.12.2026): beide Tabellen-Fixes als pnpm-Patch in Fink, bis KoliBri sie enthält
  (fink-design-system/component-library#53, Release 0.5.3). Patches für `@public-ui/components` (ESM-Build und
  Collection) und `@public-ui/hydrate`; `@fink-ui/hydrate` liefert den gepatchten KoliBri-Hydrate-Build mit, weil ein
  pnpm-Patch nur im Workspace wirkt. B6 seitdem ohne Ausnahmen (`KNOWN` leer) in Chromium, Firefox und WebKit.

### B7 · Bundle auf das Minimum optimieren

**Repository:** wie B3. **Prüfstein:** B6 muss nach jedem Schritt 0 Abweichungen zeigen.

**Hebel** (Studie, gemessen am POC):

1. **147 privat kopierte Blöcke** (Reihenfolge-Zyklen) feiner zerlegen: Dedup auf Regelebene innerhalb der Layer,
   wie `poc/lib/fragments.mjs` es für die SPA tut.
2. **Wiederholtes Styling über Hosts ziehen:** gleiche Regel (gleiche Layer, gleicher Selektor, gleicher Inhalt) unter
   mehreren Hosts als eine Regel mit `@scope (:is(host-a, host-b, …))` ausgeben – z. B. `.kol-button`-Teile, die in
   4.269 Selektoren fremder Komponenten vorkommen. Reihenfolge-Abhängigkeiten wie unter 1 beachten.
3. lightningcss mit Browser-Zielen (kann Syntax kürzen) und ohne unnötige Vendor-Präfixe.
4. Optional: Teilmenge je Projekt (wie A5) auch für das SSR-Bundle. Zurückgestellt (Entscheidung Auftraggeber,
   14.12.2026).

**Abnahme:** Größe (min, gzip, Brotli) und Browser-Kosten (`poc/ssr-perf.mjs`: Parse, Style-Recalc, erstes Bild)
je Schritt protokolliert; heute Stufe 1: 534 KB min, 42,9 KB gzip, 28,8 KB Brotli, 37 ms Parse, 69 ms Recalc
(CPU 4×).

**Stand 14.12.2026 (adopted-style-sheets 1.2.0-rc.8):** Ziel erreicht mit Hebel 1 und 2 zusammen; Hebel 3 geprüft.

- Der Generator teilt jetzt einzelne Regeln statt ganzer Layer-Blöcke: gleiche Regel (gleicher Layer, gleicher Text)
  unter mehreren Hosts einmal mit `@scope (:is(…))`, auch wenn die Sheets sonst verschieden sind; Regeln in Folge für
  dieselben Tags teilen sich ein `@scope`. Reihenfolge je Tag bleibt (Zyklen kosten Kopien einzelner Regeln: 278).
- Gemessen am Bundle des Fink-Themes (97 Tags), vorher → nachher: 512,7 → 341,7 KB min (−33 %), 44,1 → 41,5 KB gzip.
  Preludes 58,9 KB (17 %). Browser-Kosten (119 Proben auf einer Seite, Chromium 158, CPU 4×, Median aus 7, zwei
  Reihen): Parse 17,8/18,2 → 14,7/14,9 ms, Style-Recalc 832/756 → 511/489 ms, FCP 344/360 → 312/304 ms.
- B6 danach: 0 neue Abweichungen in Chromium und Firefox.
- Hebel 3 (lightningcss mit Browser-Zielen, die `@scope` können): Bundle größer (514,7 statt 512,7 KB min), verworfen.
- Obergrenze ohne jede doppelte Regel (Preludes nicht mitgezählt): 279,9 KB min / 37,9 KB gzip.

**Stand 14.12.2026, Entscheidung Auftraggeber: vorerst alles mit SC.** `@scope` ist erst „Baseline newly available“
(Firefox 146, Dezember 2025; „widely available“ etwa Mitte 2028); KoliBri nutzt nur, was übergreifend konsistent
funktioniert. Die `@scope`-Variante folgt mit fink-design-system/component-library#44.

- Generator (1.2.0-rc.8): Kapselung `class` als Standard. Stencils Scope-Klassen in `:where()` je Selektorteil
  (Spezifität wie im Shadow Root), eigener Host ausgenommen (`<Host class="kol-select">` trägt die Scope-Klasse auch:
  der „kol-select-Fehler“ der Studie), Host-Regeln als `:where(.sc-<id>-h)`, `::slotted` als Kinder der Slot-Container.
  Regeln unter ihren Klassen verschachtelt (CSS-Nesting, Baseline widely available seit Juni 2026), sonst stünde die
  Klassenliste in jedem Selektorteil (ohne Nesting: 1.543,5 KB min). `@scope` bleibt als Option `encapsulation: 'scope'`.
- Komponenten: `fink-code-block` rendert die Syntax-Tokens als Elemente statt per `innerHTML` (ohne Scope-Klasse
  sonst ungestylt).
- Gemessen (Chromium 158, CPU 4×, Median aus 7, zwei Reihen), 119 Proben auf einer Seite:

| Bundle                           | min      | gzip    | Parse        | Style-Recalc | FCP        |
| -------------------------------- | -------- | ------- | ------------ | ------------ | ---------- |
| `@scope`, Layer-Blöcke (rc.7)    | 511,6 KB | 44,1 KB | 17,7/19,2 ms | 737/946 ms   | 364/344 ms |
| `@scope`, Regel-Ebene            | 340,7 KB | 41,5 KB | 15,4/15,9 ms | 517/546 ms   | 316/312 ms |
| SC, Regel-Ebene + Nesting (rc.8) | 373,7 KB | 41,8 KB | 13,5/14,5 ms | 274/271 ms   | 308/308 ms |

- B6 mit SC: 0 neue Abweichungen in Chromium und Firefox (Ausnahmen weiter nur die zwei KoliBri-Tabellen).
- Mit B1 Schritt 1 (Theme-Anteil der Fink-Komponenten als `FINK-*`, component-library, 14.12.2026), gemessen am
  lokalen Build (gzip Stufe 9, Brotli Stufe 11): 379,3 KB min, 42,94 KB gzip, 30,9 KB Brotli. Gegenüber Stufe 1
  (534 KB / 42,9 KB / 28,8 KB) ist die Datei 29 % kleiner, gzip ist gleich, Brotli 2,1 KB größer.
- Generator 1.2.0-rc.9: Option `hostScoped`. Den Ausschluss `:not(.sc-<id>-h)` braucht nur ein Host, der selbst die
  Scope-Klasse trägt (`<Host class>`); der Fink-Build erkennt das an den Quellen: nur `kol-select` und
  `kol-table-stateful` (deckt sich mit dem SSR-Markup der 119 Proben). Gemessen am lokalen Build (gzip 9, Brotli 11):
  388,4 → 346,9 KB min (−10,7 %), 43,98 → 41,47 KB gzip, 31,64 → 31,01 KB Brotli. Gegenüber Stufe 1 jetzt 35 % kleiner,
  gzip 1,4 KB kleiner, Brotli 2,2 KB größer. B6 danach in Chromium, Firefox und WebKit ohne Abweichung (WebKit ohne die
  bekannten kolicons-404). Browser-Kosten (119 Proben, Chromium 158, CPU 4×, Median aus 7, zwei Reihen): Parse
  13,4/14,5 → 12,1/12,4 ms, Style-Recalc 272/274 → 261/248 ms, FCP 300/308 → 288/280 ms. Umgesetzt in
  fink-design-system/component-library#50.

### B8 · Host-Regeln nach der Hydration (später)

Nach der Hydration stehen die `:scope`-Regeln des Bundles im Dokument und gelten weiter für den Host; Regeln aus dem
Dokument schlagen `:host` im Shadow Root. Bei gleichem Theme sind die Werte gleich, bei einem Theme-Wechsel zur Laufzeit
nicht. Auf Wunsch des Auftraggebers zurückgestellt. Lösungsidee zum Prüfen: Scope-Wurzel nur für noch nicht hydrierte
Hosts (Achtung: Stencil setzt die Klasse `hydrated` schon im SSR-Markup, sie taugt dafür nicht).

---

## Phase K – Zwischenebene nach KoliBri ziehen (später)

Feature- und Codeänderungen in KoliBri erst, wenn die Fink-Umsetzung sich bewährt hat (Entscheidung Auftraggeber).
Repository `public-ui/kolibri`; in der Studien-Session nicht freigegeben.

| Session | Ziel                                                                        | Vorlage in Fink         |
| ------- | --------------------------------------------------------------------------- | ----------------------- |
| K1      | Light-DOM-Option (E2) in `@public-ui/hydrate`                               | B4 (`@fink-ui/hydrate`) |
| K2      | Benannte Slots im Tabs-Template (E5)                                        | B5                      |
| K3      | SSR-Bundle für `@public-ui/theme-*` mit dem Generator aus B3 (Präfix `kol`) | B3                      |

Das Dependency-Update von adopted-style-sheets in KoliBri gehört nicht hierher, sondern zu A4.

---

## Risiken

| Risiko                                             | Wirkung                                               | Gegenmaßnahme                                                            |
| -------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------ |
| Browser ohne `@scope` (vor Firefox 146, Dez. 2025) | Komponenten bis zur Hydration ungestylt               | Variante SC (Stencil-Scope-Klassen) als Rückfall; Browser-Ziel festlegen |
| CSS der App ohne Layer                             | schlägt vor der Hydration alle Komponenten-Layer      | in Kauf genommen (Entscheidung); im Projekt per Layer optimierbar        |
| Prüfstand vergleicht per Index                     | falsche Abweichungen bei unterschiedlicher Knotenzahl | B6: je Komponente und mit stabiler Zuordnung                             |
| Zwei Kopien von adopted-style-sheets auf `window`  | KoliBris Kopie liest Daten der Fink-Kopie falsch      | A3 Schritt 0: `THEMES` bleibt String, Kompatibilitätstest                |
| Paketschnitt ist ein Breaking Change               | Apps auf Fink 0.1.x müssen das Theme registrieren     | P0: Einzeiler-Einstieg `/auto`, Migrationshinweis                        |
| Doppelte `s-id` bei mehreren SSR-Fragmenten        | Hydration ordnet Knoten falsch zu                     | B4 Schritt 4: bestätigt, behoben mit `idOffset` je Fragment              |
| Basis-CSS-Extraktion aus dem ESM-Build             | bricht bei Stencil-Änderungen                         | B3 Schritt 1: aus Quellen/`dist/collection` lesen                        |
