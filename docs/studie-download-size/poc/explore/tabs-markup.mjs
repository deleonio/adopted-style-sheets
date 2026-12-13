// Zeigt das Light-DOM-SSR-Markup von fink-tabs (Grundlage für E5): Inhalte behalten slot="tab-i" und `hidden`,
// die Panels enthalten leere <slot name="tabpanel-slot-i">. Aufruf (in poc/): node explore/tabs-markup.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const h = require('../.packages/public-ui-hydrate/package/dist/index.js');
h.setTagTransformer((t) => t.replace(/^kol-/, 'fink-'));
const r = await h.renderToString(
	`<fink-tabs _label="T" _tabs='[{"_label":"Eins"},{"_label":"Zwei"}]'><p slot="tab-0">Inhalt 0</p><p slot="tab-1">Inhalt 1</p></fink-tabs>`,
	{ fullDocument: false, serializeShadowRoot: 'scoped', prettyHtml: true },
);
console.log(r.html);
