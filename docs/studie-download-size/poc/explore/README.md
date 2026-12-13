# Ad-hoc-Messungen der Studie

Kleine Skripte, mit denen einzelne Zahlen der Studie entstanden sind. Aufruf aus `poc/` nach `node extract-maps.mjs`
(bzw. für SSR nach dem Entpacken der Pakete nach `.packages/`, siehe Reproduktion im Report).

| Skript                    | Liefert                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `icon-subsets.mjs`        | Größe von Font Awesome, Codicons gesamt/Basis/Glyphen und einer Teilmenge von 35 Codicons |
| `theme-form-a-vs-b.mjs`   | Theme-Modul als Fragment-Listen (Form A) gegen zur Laufzeit verkettete Fragmente (Form B) |
| `v4i-safe.mjs`            | Fragment-Modul ohne Font Awesome, mit allen Codicons                                      |
| `fragment-thresholds.mjs` | Mindestgröße der Fragmente (0/256/1024/2048 B): Anzahl Sheets, Bytes, `verify()`-Befunde  |
| `tabs-markup.mjs`         | Light-DOM-SSR-Markup von `fink-tabs` (Ursache für E5)                                     |
