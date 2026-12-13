/**
 * Misst die Download-Größe des Themings je Lösungsvariante und Nutzungsszenario.
 *
 *   node measure.mjs            → Tabellen auf stdout (Markdown), Rohdaten in data/results.json
 *
 * Methode: Jede Auslieferungseinheit (Chunk) wird so erzeugt, wie ein Build sie ausliefern würde – als ES-Modul mit
 * den CSS-Texten als String-Literalen (`export default {...}`) – und einzeln komprimiert (gzip -9, Brotli q11, wie bei
 * statisch vorkomprimierten Dateien). Summiert wird je Seitenaufruf mit leerem Cache. 1 KB = 1.024 Byte.
 *
 * Runden: R0 = Erstbewertung (Icon-Split entfernt alle Icon-Klassen), R1 = nach Kreuzverhör 1 (Icon-Pack-Opt-in:
 * Font Awesome nur auf Wunsch, Codicons nur genutzte Glyphen; zusätzlich V9 Co-Location), Sensitivitäten für Runde 2.
 */
import fs from 'node:fs';
import path from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { transform } from 'lightningcss';

import { sizes } from './lib/sizes.mjs';
import { isIconRule, joinRules, splitRules, withIconSubset } from './lib/css-rules.mjs';
import { buildFragments, verify } from './lib/fragments.mjs';
import { FINK_CODICONS, SCENARIOS, SITE_CODICONS } from './scenarios.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const DATA = path.join(HERE, 'data');
const MAP = JSON.parse(fs.readFileSync(path.join(DATA, 'fink-map.json'), 'utf8'));
const CHUNKS = JSON.parse(fs.readFileSync(path.join(DATA, 'chunks.json'), 'utf8'));
const COMPONENT_KEYS = Object.keys(MAP).filter((k) => k !== 'GLOBAL' && k !== 'PROPERTIES');

const moduleText = (obj) => Buffer.from(`export default ${JSON.stringify(obj)};`);
const sum = (list) =>
	list.reduce((a, s) => ({ raw: a.raw + s.raw, gzip: a.gzip + s.gzip, brotli: a.brotli + s.brotli, requests: a.requests + (s.requests ?? 1) }), {
		raw: 0,
		gzip: 0,
		brotli: 0,
		requests: 0,
	});
const cache = new Map();
const chunk = (id, obj) => {
	if (!cache.has(id)) cache.set(id, sizes(moduleText(obj)));
	return cache.get(id);
};
const minify = (css) => transform({ filename: 'x.css', code: Buffer.from(css.replace(/^﻿/, '')), minify: true }).code.toString();

// ---- Vorbereitung je Ausprägung ------------------------------------------------------------------------------------
function prepare(tag, { icons, minifyCss = false, minFragmentBytes = 1024 }) {
	const map = minifyCss ? Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, minify(v)])) : MAP;
	const rules = splitRules(map.GLOBAL);
	const slimGlobal = icons === 'strip' ? joinRules(rules.filter((r) => !isIconRule(r))) : joinRules(withIconSubset(rules, icons));
	const fragments = buildFragments(map, { minFragmentBytes });
	const problems = verify(fragments);
	if (problems.length > 0) throw new Error(`Fragmente weichen ab: ${problems.join(', ')}`);
	return { tag, map, slimGlobal, fragments };
}

const pick = (map, keys) => Object.fromEntries(keys.filter((k) => map[k] !== undefined).map((k) => [k, map[k]]));
const sheetsFor = (p, keys) => [...new Set(keys.flatMap((k) => p.fragments.keys[k] ?? []))];
const fragmentModule = (p, keys, slim) => ({
	GLOBAL: slim ? p.slimGlobal : p.map.GLOBAL,
	sheets: Object.fromEntries(sheetsFor(p, keys).map((s) => [s, p.fragments.sheets.get(s)])),
	keys: Object.fromEntries(keys.map((k) => [k, p.fragments.keys[k]])),
});
const core = (p) => chunk(`${p.tag}:core-slim`, { GLOBAL: p.slimGlobal });

// ---- Co-Location (V9): Theme-Teil reist im Lazy-Chunk der Komponente mit --------------------------------------------
const ESM = path.join(HERE, '.packages/fink-ui-components-0.1.16/package/dist/esm');
const entryFiles = fs.existsSync(ESM) ? fs.readdirSync(ESM).filter((f) => /^kol-.*\.entry/.test(f)) : [];
const entryOf = (key) => {
	const name = key.toLowerCase();
	const file = entryFiles.find((f) => f.startsWith(`${name}.entry`)) ?? entryFiles.find((f) => f.startsWith(`${name}_`) || f.includes(`_${name.slice(4)}`));
	return file ? fs.readFileSync(path.join(ESM, file)) : null;
};
const marginal = (base, extra) => {
	const both = Buffer.concat([base, Buffer.from('\n'), extra]);
	const g = (b) => gzipSync(b, { level: 9 }).length;
	const br = (b) => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
	return { raw: extra.length, gzip: g(both) - g(base), brotli: br(both) - br(base), requests: 0 };
};

// ---- Varianten -----------------------------------------------------------------------------------------------------
const VARIANTS = {
	V0: ['Status quo: ganzes Theme, ein Chunk', (p) => [chunk(`${p.tag}:all`, p.map)]],
	V1: ['Build-Teilmenge je App', (p, app) => [chunk(`${p.tag}:subset:${app}`, pick(p.map, ['GLOBAL', ...app]))]],
	V2: [
		'Lazy je Komponente',
		(p, _a, page) => [chunk(`${p.tag}:core`, pick(p.map, ['GLOBAL'])), ...page.map((k) => chunk(`${p.tag}:key:${k}`, pick(p.map, [k])))],
	],
	V3: ['Icon-Split, sonst wie V0', (p) => [chunk(`${p.tag}:all-slim`, { ...p.map, GLOBAL: p.slimGlobal })]],
	V4: ['Fragment-Dedup, ganzes Theme', (p) => [chunk(`${p.tag}:frag-all`, fragmentModule(p, COMPONENT_KEYS, false))]],
	V4I: ['Fragment-Dedup + Icon-Split, ganzes Theme', (p) => [chunk(`${p.tag}:frag-all-slim`, fragmentModule(p, COMPONENT_KEYS, true))]],
	V5: ['Build-Teilmenge + Dedup + Icon-Split', (p, app) => [chunk(`${p.tag}:v5:${app}`, fragmentModule(p, app, true))]],
	V6: ['Lazy je Komponente + Icon-Split', (p, _a, page) => [core(p), ...page.map((k) => chunk(`${p.tag}:key:${k}`, pick(p.map, [k])))]],
	V7: [
		'Lazy Fragmente + Icon-Split',
		(p, _a, page) => [core(p), ...sheetsFor(p, page).map((s) => chunk(`${p.tag}:sheet:${s}`, { [s]: p.fragments.sheets.get(s) }))],
	],
	V8: [
		'Hybrid: Einstiegs-Kern gebündelt, Rest lazy je Komponente',
		(p, _a, page, entry) => {
			const coreSheets = new Set(sheetsFor(p, entry));
			const seen = new Set();
			const rest = [];
			for (const k of page) {
				const own = p.fragments.keys[k].filter((s) => !coreSheets.has(s) && !seen.has(s));
				own.forEach((s) => seen.add(s));
				if (own.length > 0) rest.push(chunk(`${p.tag}:v8:${own.join('+')}`, Object.fromEntries(own.map((s) => [s, p.fragments.sheets.get(s)]))));
			}
			return [chunk(`${p.tag}:v8core:${entry}`, fragmentModule(p, entry, true)), ...rest];
		},
	],
	V9: [
		'Co-Location: Theme-Teil im Lazy-Chunk der Komponente, gemeinsame Fragmente als eigene Chunks',
		(p, _a, page) => {
			const shared = sheetsFor(p, page).filter((s) => !s.includes('#'));
			const own = page.map((k) => {
				const sheets = p.fragments.keys[k].filter((s) => s.includes('#'));
				const base = entryOf(k);
				const text = moduleText(Object.fromEntries(sheets.map((s) => [s, p.fragments.sheets.get(s)])));
				return base ? marginal(base, text) : { ...sizes(text), requests: 0 };
			});
			return [core(p), ...shared.map((s) => chunk(`${p.tag}:sheet:${s}`, { [s]: p.fragments.sheets.get(s) })), ...own];
		},
	],
};

/** CSS-Bytes, die der Browser für die Seite parst (je eindeutigem Sheet einmal; CSS_SHEET_CACHE teilt gleiche Strings). */
const parsedBytes = (vid, p, page) => {
	const fragmented = ['V4', 'V4I', 'V5', 'V7', 'V8', 'V9'].includes(vid);
	const global = ['V0', 'V1', 'V2', 'V4'].includes(vid) ? p.map.GLOBAL : p.slimGlobal;
	const sheets = fragmented ? sheetsFor(p, page).map((s) => p.fragments.sheets.get(s)) : page.map((k) => p.map[k]);
	return Buffer.byteLength(global) + sheets.reduce((a, s) => a + Buffer.byteLength(s), 0);
};

// ---- Messung -------------------------------------------------------------------------------------------------------
const run = (label, prepared, variants = Object.keys(VARIANTS)) => {
	const out = {};
	for (const [sid, scenario] of Object.entries(SCENARIOS)) {
		const sc = { ...scenario, app: scenario.app ?? COMPONENT_KEYS, page: scenario.page ?? COMPONENT_KEYS };
		const entry = sc.entry ?? sc.page;
		const p = prepared(sid);
		out[sid] = { name: sc.name, app: sc.app.length, page: sc.page.length, variants: {} };
		for (const vid of variants) {
			const [name, fn] = VARIANTS[vid];
			const pageLoad = sum(fn(p, sc.app, sc.page, entry));
			const session = sum([...new Set([...fn(p, sc.app, sc.page, entry), ...fn(p, sc.app, sc.app, entry)])]);
			out[sid].variants[vid] = { name, pageLoad, session, parsedCss: parsedBytes(vid, p, sc.page) };
		}
	}
	return { label, scenarios: out };
};

const iconsFor = (sid) => (sid === 'S5' ? SITE_CODICONS : FINK_CODICONS);
const R0 = prepare('r0', { icons: 'strip' });
const R1 = Object.fromEntries(Object.keys(SCENARIOS).map((sid) => [sid, prepare(`r1:${sid}`, { icons: iconsFor(sid) })]));
const R1M = Object.fromEntries(Object.keys(SCENARIOS).map((sid) => [sid, prepare(`r1m:${sid}`, { icons: iconsFor(sid), minifyCss: true })]));

const results = {
	chunks: CHUNKS,
	structure: {
		keys: Object.keys(MAP).length,
		totalBytes: Object.values(MAP).reduce((a, v) => a + Buffer.byteLength(v), 0),
		globalBytes: Buffer.byteLength(MAP.GLOBAL),
		globalStrippedBytes: Buffer.byteLength(R0.slimGlobal),
		globalSubsetBytes: Buffer.byteLength(R1.S2.slimGlobal),
		componentBytes: COMPONENT_KEYS.reduce((a, k) => a + Buffer.byteLength(MAP[k]), 0),
		fragmentBytes: [...R0.fragments.sheets.values()].reduce((a, v) => a + Buffer.byteLength(v), 0),
		fragmentSheets: R0.fragments.sheets.size,
		sharedFragments: [...R0.fragments.sheets.keys()].filter((s) => !s.includes('#')).length,
		avgSheetsPerKey: +(COMPONENT_KEYS.reduce((a, k) => a + R0.fragments.keys[k].length, 0) / COMPONENT_KEYS.length).toFixed(1),
		maxSheetsPerKey: Math.max(...COMPONENT_KEYS.map((k) => R0.fragments.keys[k].length)),
		perKey: Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, sizes(Buffer.from(v))])),
	},
	r0: run('R0 Erstbewertung', () => R0, ['V0', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8']),
	r1: run('R1 nach Kreuzverhör 1', (sid) => R1[sid]),
	r1min: run('R1 + Minifizierung (lightningcss)', (sid) => R1M[sid], ['V0', 'V4I', 'V5', 'V9']),
	sensitivity: {},
};

// Sensitivität 1: Kompressionsstufen (On-the-fly-Kompression am Server statt vorkomprimiert)
{
	const levels = {
		'gzip-1': (b) => gzipSync(b, { level: 1 }).length,
		'gzip-6': (b) => gzipSync(b, { level: 6 }).length,
		'gzip-9': (b) => gzipSync(b, { level: 9 }).length,
		'br-5': (b) => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length,
		'br-11': (b) => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
	};
	const p = R1.S2;
	const app = SCENARIOS.S2.app;
	const units = {
		V0: [MAP],
		V4I: [fragmentModule(p, COMPONENT_KEYS, true)],
		V5: [fragmentModule(p, app, true)],
		V7: [{ GLOBAL: p.slimGlobal }, ...sheetsFor(p, app).map((s) => ({ [s]: p.fragments.sheets.get(s) }))],
	};
	results.sensitivity.compression = Object.fromEntries(
		Object.entries(units).map(([vid, objs]) => [
			vid,
			Object.fromEntries(Object.entries(levels).map(([l, f]) => [l, objs.reduce((a, o) => a + f(moduleText(o)), 0)])),
		]),
	);
}
// Sensitivität 2: Mindestgröße gemeinsamer Fragmente (Bytes vs. Anzahl Sheets/Anfragen)
results.sensitivity.minFragment = Object.fromEntries(
	[0, 256, 1024, 4096, 16384].map((min) => {
		const p = prepare(`mf${min}`, { icons: FINK_CODICONS, minFragmentBytes: min });
		const s2 = sum([VARIANTS.V7[1](p, null, SCENARIOS.S2.page)].flat());
		const s5v7 = sum([VARIANTS.V7[1](p, null, COMPONENT_KEYS)].flat());
		const s5v4 = sum([VARIANTS.V4I[1](p)].flat());
		return [
			min,
			{ sheets: p.fragments.sheets.size, shared: [...p.fragments.sheets.keys()].filter((s) => !s.includes('#')).length, V7_S2: s2, V7_S5: s5v7, V4I_S5: s5v4 },
		];
	}),
);

fs.writeFileSync(path.join(DATA, 'results.json'), JSON.stringify(results, null, '\t'));

// ---- Ausgabe -------------------------------------------------------------------------------------------------------
const kb = (b) => (b / 1024).toFixed(1).replace('.', ',');
const pct = (a, b) => `${a <= b ? '−' : '+'}${Math.abs(Math.round(((a - b) / b) * 100))} %`;
const { perKey, ...structure } = results.structure;
console.log('Struktur', structure);
console.log(
	`Realer Fink-Theme-Chunk: ${kb(CHUNKS.finkThemeChunk.raw)} KB roh / ${kb(CHUNKS.finkThemeChunk.gzip)} KB gzip / ${kb(CHUNKS.finkThemeChunk.brotli)} KB Brotli`,
);
for (const r of [results.r0, results.r1, results.r1min]) {
	console.log(`\n# ${r.label}`);
	for (const [sid, sc] of Object.entries(r.scenarios)) {
		console.log(`\n## ${sid} ${sc.name} (App ${sc.app} Tags, Seite ${sc.page} Tags)\n`);
		console.log('| Variante | Seite gzip KB | Seite Brotli KB | Anfragen | Sitzung gzip KB | geparstes CSS KB | Δ gzip ggü. V0 |');
		console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
		const base = sc.variants.V0.pageLoad.gzip;
		for (const [vid, v] of Object.entries(sc.variants)) {
			console.log(
				`| ${vid} | ${kb(v.pageLoad.gzip)} | ${kb(v.pageLoad.brotli)} | ${v.pageLoad.requests} | ${kb(v.session.gzip)} | ${kb(v.parsedCss)} | ${pct(v.pageLoad.gzip, base)} |`,
			);
		}
	}
}
console.log('\n# Sensitivität Kompression (S2, Summe Bytes)\n', results.sensitivity.compression);
console.log('\n# Sensitivität Mindestgröße Fragment\n', JSON.stringify(results.sensitivity.minFragment, null, 1));
