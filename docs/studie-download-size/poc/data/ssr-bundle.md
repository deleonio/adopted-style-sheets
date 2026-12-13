# SSR-Bundles (npm run ssr:bundle)

```
scopeCss == SSR-Ausgabe: 50/50
{
 "variant": "statusquo",
 "blocks": 118,
 "privatized": 274,
 "orderStatementDroppedByMinifier": true,
 "layerOrder": "kol-a11y > kol-global > kol-component > kol-theme-global > kol-theme-component > kol-forced-colors > kol-theme-forced-colors",
 "phLeft": 0,
 "hostLeft": 0,
 "slottedLeft": 0,
 "bundle": {
  "minKB": "1198.6",
  "gzKB": "100.1",
  "brKB": "69.2",
  "mapKB": "1408.7"
 },
 "baseOnlyNoDedup": {
  "minKB": "729.5",
  "gzKB": "54.5",
  "brKB": "39.9"
 }
}
scopeCss == SSR-Ausgabe: 50/50
{
 "variant": "stufe1",
 "blocks": 118,
 "privatized": 147,
 "orderStatementDroppedByMinifier": true,
 "layerOrder": "kol-a11y > kol-global > kol-component > kol-theme-global > kol-theme-component > kol-forced-colors > kol-theme-forced-colors",
 "phLeft": 0,
 "hostLeft": 0,
 "slottedLeft": 0,
 "bundle": {
  "minKB": "707.3",
  "gzKB": "61.3",
  "brKB": "43.9",
  "mapKB": "846.1"
 },
 "baseOnlyNoDedup": {
  "minKB": "729.5",
  "gzKB": "54.5",
  "brKB": "39.9"
 }
}
{
 "variant": "tag-scope/statusquo/kol",
 "blocks": 165,
 "privatized": 274,
 "orderStatementDroppedByMinifier": true,
 "layerOrder": "kol-a11y > kol-global > kol-component > kol-theme-global > kol-theme-component > kol-forced-colors > kol-theme-forced-colors",
 "hostLeft": 0,
 "slottedLeft": 0,
 "scopeRules": 346,
 "bundle": {
  "minKB": "915.6",
  "gzKB": "71.8",
  "brKB": "44.6",
  "mapKB": "1075.6"
 }
}
{
 "variant": "tag-scope/stufe1/kol",
 "blocks": 165,
 "privatized": 147,
 "orderStatementDroppedByMinifier": true,
 "layerOrder": "kol-a11y > kol-global > kol-component > kol-theme-global > kol-theme-component > kol-forced-colors > kol-theme-forced-colors",
 "hostLeft": 0,
 "slottedLeft": 0,
 "scopeRules": 272,
 "bundle": {
  "minKB": "533.7",
  "gzKB": "42.9",
  "brKB": "28.8",
  "mapKB": "650.1"
 }
}
{
 "variant": "tag-scope/stufe1/fink",
 "blocks": 165,
 "privatized": 147,
 "orderStatementDroppedByMinifier": true,
 "layerOrder": "kol-a11y > kol-global > kol-component > kol-theme-global > kol-theme-component > kol-forced-colors > kol-theme-forced-colors",
 "hostLeft": 0,
 "slottedLeft": 0,
 "scopeRules": 272,
 "bundle": {
  "minKB": "534.3",
  "gzKB": "42.9",
  "brKB": "28.8",
  "mapKB": "650.7"
 }
}
```

# Treue im Browser (npm run ssr:compare)

Reihenfolge: (1) 10 KoliBri-Komponenten, Präfix kol, TS Status quo; (2) dieselbe Seite, SC Status quo; (3) 18 Komponenten (+ Tabs, Combobox, Meter, Dialog, 4 Fink-Komponenten), Präfix fink, TS Stufe 1; (4) wie (3) ohne nicht umgehängte benannte Slots; (5) Slot-Inhalte.

```
Elemente verglichen: 97, mit Abweichung: 0
Elemente verglichen: 97, mit Abweichung: 7
je Komponente: {"kol-select":7}
kol-select kol-select.kol-select | height: A=40px B=70px; padding: A=0px 16px 0px 0px B=0px
kol-select div.kol-form-field.kol-form-field-select.kol-form-field--has-value | width: A=624px B=640px; grid-template-columns: A=624px B=640px
kol-select label.kol-form-field__label | width: A=624px B=640px
Elemente verglichen: 211, mit Abweichung: 21
je Komponente: {"kol-tabs":21}
kol-tabs: Knotenanzahl A=23 B=21
kol-tabs fink-tabs. | height: A=52px B=104px
kol-tabs p. | display: A=none B=grid; width: A=auto B=640px; height: A=auto B=104px; margin: A=16px 0px B=0px; grid-template-columns: A=none B=640px
kol-tabs p. | display: A=none B=flex; width: A=auto B=640px; height: A=auto B=44px; margin: A=16px 0px B=0px; background-color: A=rgba(0, 0, 0, 0) B=rgb(247, 246, 251); gap: A=normal B=32px
Elemente verglichen: 211, mit Abweichung: 4
je Komponente: {"kol-tabs":4}
kol-tabs fink-tabs. | height: A=52px B=104px
kol-tabs div.kol-tabs.kol-tabs--align-top | height: A=52px B=104px
kol-tabs div.kol-tabs__content | height: A=8px B=60px
gleich: card display=block; margin=0px; padding=0px; font-size=16px; font-weight=400; line-height=normal; color=rgb(0, 0, 0); font-family=Inter, "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif
gleich: accordion display=block; margin=16px 0px; padding=0px; font-size=16px; font-weight=400; line-height=normal; color=rgb(0, 0, 0); font-family=Inter, "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif
```

# Ohne Layer-Reihenfolge als erstes CSS im Dokument (ORDER_FIRST=0, 10 Komponenten)

```
Tag-Scope (tag-statusquo):        Elemente verglichen: 97, mit Abweichung: 4
Stencil-Scope-Klassen (statusquo): Elemente verglichen: 97, mit Abweichung: 11
```

Stencil-Scope-Klassen mit Layer-Reihenfolge zuerst und ohne BEM-Klasse `kol-select` am Host (Markup von Hand angepasst): 97 Elemente, 0 Abweichungen.
