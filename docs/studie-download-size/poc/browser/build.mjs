/**
 * Erzeugt für den Browser-POC je Variante eine Seite mit den Theme-Modulen, wie ein Build sie ausliefern würde.
 * Die Komponenten sind Platzhalter-Custom-Elements mit Shadow Root, die wie Stencil `hydrated` setzen und
 * `setThemeStyle()` aufrufen; gemessen wird nur das Theming (adopted-style-sheets + Theme-CSS).
 *
 *   node browser/build.mjs   → browser/out/<variante>/<szenario>/index.html
 */
import fs from 'node:fs';
import { buildSync } from 'esbuild';
import path from 'node:path';

import { joinRules, splitRules, withIconSubset } from '../lib/css-rules.mjs';
import { buildFragments } from '../lib/fragments.mjs';
import { FINK_CODICONS, SCENARIOS, SITE_CODICONS } from '../scenarios.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(HERE, 'out');
const MAP = JSON.parse(fs.readFileSync(path.join(HERE, '../data/fink-map.json'), 'utf8'));
const LIB = path.join(HERE, '../../../../src/index.ts');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'lib'), { recursive: true });
// adopted-style-sheets aus dem Quelltext dieses Branches, samt loglevel, wie es in einer Komponentenbibliothek gebündelt wäre.
buildSync({ entryPoints: [LIB], bundle: true, minify: true, format: 'esm', outfile: path.join(OUT, 'lib/index.mjs'), logLevel: 'error' });

// Icon-Pack-Opt-in (Stand nach Kreuzverhör 1): Font Awesome entfällt, Codicons nur mit genutzten Glyphen.
const slimGlobalFor = (sid) => joinRules(withIconSubset(splitRules(MAP.GLOBAL), sid === 'S5' ? SITE_CODICONS : FINK_CODICONS));
const frag = buildFragments(MAP, { minFragmentBytes: 1024 });
const file = (id) => id.replace(/[^A-Za-z0-9-]/g, '_');
const write = (rel, text) => {
	fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
	fs.writeFileSync(path.join(OUT, rel), text);
};
const mod = (value) => `export default ${JSON.stringify(value)};\n`;

// Gemeinsame Sheet-Module (für Lazy-Varianten)
for (const [id, css] of frag.sheets) write(`sheets/${file(id)}.js`, mod(css));
for (const key of Object.keys(MAP)) write(`keys/${key}.js`, mod(MAP[key]));

const loaderFor = (key) =>
	`() => Promise.all([${frag.keys[key].map((s) => `import('../../sheets/${file(s)}.js')`).join(',')}]).then((m) => m.map((x) => x.default))`;
const sheetsOf = (keys) => [...new Set(keys.flatMap((k) => frag.keys[k]))];
const COMPONENT_KEYS = Object.keys(MAP).filter((k) => k !== 'GLOBAL' && k !== 'PROPERTIES');

/** Liefert den Quelltext des Theme-Moduls einer Variante (exportiert eine Map für register()). */
const VARIANTS = {
	V0: () => `export default ${JSON.stringify(MAP)};`,
	V4I: (sc, sid) => {
		const sheets = Object.fromEntries(sheetsOf(COMPONENT_KEYS).map((s) => [s, frag.sheets.get(s)]));
		return `const S = ${JSON.stringify(sheets)};\nexport default { GLOBAL: ${JSON.stringify(slimGlobalFor(sid))}, ${COMPONENT_KEYS.map((k) => `${JSON.stringify(k)}: ${JSON.stringify(frag.keys[k])}.map((s) => S[s])`).join(',')} };`;
	},
	V2: () =>
		`export default { GLOBAL: ${JSON.stringify(MAP.GLOBAL)}, ${COMPONENT_KEYS.map((k) => `${JSON.stringify(k)}: () => import('../../keys/${k}.js')`).join(',')} };`,
	V5: (sc, sid) => {
		const sheets = Object.fromEntries(sheetsOf(sc.app).map((s) => [s, frag.sheets.get(s)]));
		return `const S = ${JSON.stringify(sheets)};\nexport default { GLOBAL: ${JSON.stringify(slimGlobalFor(sid))}, ${sc.app.map((k) => `${JSON.stringify(k)}: ${JSON.stringify(frag.keys[k])}.map((s) => S[s])`).join(',')} };`;
	},
	V7: (sc, sid) =>
		`export default { GLOBAL: ${JSON.stringify(slimGlobalFor(sid))}, ${COMPONENT_KEYS.map((k) => `${JSON.stringify(k)}: ${loaderFor(k)}`).join(',')} };`,
	// V7 mit Preload-Hinweisen für die Fragmente der Seite (Router/SSR kennt die Komponenten der Route).
	V7p: (sc, sid) => VARIANTS.V7(sc, sid),
	V8: (sc, sid) => {
		const entry = sc.entry ?? sc.page;
		const sheets = Object.fromEntries(sheetsOf(entry).map((s) => [s, frag.sheets.get(s)]));
		const eager = new Set(entry);
		return `const S = ${JSON.stringify(sheets)};\nexport default { GLOBAL: ${JSON.stringify(slimGlobalFor(sid))}, ${COMPONENT_KEYS.map((k) => `${JSON.stringify(k)}: ${eager.has(k) ? `${JSON.stringify(frag.keys[k])}.map((s) => S[s])` : loaderFor(k)}`).join(',')} };`;
	},
};

const page = (tags, preload = []) => `<!doctype html>
<html lang="de" data-theme="fink"><head><meta charset="utf-8"><title>POC</title>${preload.map((s) => `<link rel="modulepreload" href="../../sheets/${file(s)}.js">`).join('')}</head>
<body>
<script type="module">
import { register, setThemeStyle, getThemeDetails } from '../../lib/index.mjs';
import MAP from './theme.js';
const TAGS = ${JSON.stringify(tags.map((t) => t.toLowerCase()))};
for (const tag of TAGS) {
	customElements.define(tag, class extends HTMLElement {
		connectedCallback() {
			const root = this.attachShadow({ mode: 'open' });
			root.innerHTML = '<div class="kol-' + tag.slice(4) + '">' + tag + '</div>';
			setThemeStyle(this, getThemeDetails(this));
			// Stencil setzt nach dem ersten Rendern die Klasse hydrated.
			requestAnimationFrame(() => this.classList.add('hydrated'));
		}
	});
}
await register((patch) => patch('fink', MAP, { append: false }), [], { theme: { detect: 'auto' } });
for (const tag of TAGS) for (let i = 0; i < 2; i++) document.body.append(document.createElement(tag));
const els = [...document.body.querySelectorAll(TAGS.join(','))];
const done = () => els.every((e) => e.dataset.themed === '' && getComputedStyle(e).visibility !== 'hidden');
await new Promise((resolve) => { const tick = () => (done() ? resolve() : setTimeout(tick, 5)); tick(); });
const sheets = new Set(els.flatMap((e) => [...e.shadowRoot.adoptedStyleSheets]));
window.__result = { msToThemed: performance.now(), elements: els.length, adoptedSheetObjects: sheets.size, adoptedSheetRefs: els.reduce((a, e) => a + e.shadowRoot.adoptedStyleSheets.length, 0) };
</script>
</body></html>`;

const built = [];
for (const [sid, scenario] of Object.entries(SCENARIOS)) {
	const sc = { ...scenario, app: scenario.app ?? COMPONENT_KEYS, page: scenario.page ?? COMPONENT_KEYS };
	for (const [vid, source] of Object.entries(VARIANTS)) {
		write(`${vid}/${sid}/theme.js`, source(sc, sid));
		write(`${vid}/${sid}/index.html`, page(sc.page, vid === 'V7p' ? sheetsOf(sc.page) : []));
		built.push(`${vid}/${sid}`);
	}
}
fs.writeFileSync(path.join(OUT, 'pages.json'), JSON.stringify(built));
console.log(`${built.length} Seiten in ${OUT}`);
