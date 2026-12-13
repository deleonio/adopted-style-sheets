// POC SSR ohne Shadow DOM, Variante „Tag-Scope“: EIN globales Bundle, jede Komponente unter ihrem Tag-Namen gekapselt.
// Kapselung über @scope (<tags>) to (<alle Tags der Bibliothek>, [s-sn]): Regeln greifen weder in verschachtelte
// Komponenten noch in Slot-Inhalte der App (Stencil markiert relozierte Slot-Knoten mit s-sn). Ohne :scope bekommen
// Selektoren keine Zusatz-Spezifität, :host → :scope behält (0,1,0): Spezifität wie im Shadow Root.
// Identische Layer-Blöcke mehrerer Komponenten stehen einmal mit @scope (:is(Liste)).
// Aufruf (in poc/): [PREFIX=fink] node ssr-bundle-tag.mjs <out-dir> data/ssr-base.json <statusquo|stufe1>
// PREFIX: Tag-Präfix, unter dem die KoliBri-Komponenten gerendert werden (Fink: transformTagName kol- → fink-).
import fs from 'node:fs';
import zlib from 'node:zlib';
import postcss from 'postcss';
import { transform } from 'lightningcss';
import { splitRules, joinRules, isIconRule } from './lib/css-rules.mjs';

const [OUT, BASE, VARIANT] = process.argv.slice(2);
const theme = JSON.parse(fs.readFileSync('./data/fink-map.json', 'utf8'));
const base = JSON.parse(fs.readFileSync(BASE, 'utf8'));
const allTags = Object.keys(base);
const kolTags = allTags.filter((t) => t.startsWith('kol-'));
const finkTags = allTags.filter((t) => t.startsWith('fink-'));
const PREFIX = process.env.PREFIX ?? 'kol';
// FINK_LAYER: Layer für das Fink-eigene Komponenten-CSS (heute ohne Layer = ''). Entscheidung E1: z. B. kol-component.
const FINK_LAYER = process.env.FINK_LAYER ?? '';
const tagName = (t) => t.replace(/^kol-/, `${PREFIX}-`);
const ORDER = '@layer kol-a11y, kol-global, kol-component, kol-theme-global, kol-theme-component, kol-forced-colors, kol-theme-forced-colors;';
// Stencil-SSR setzt s-id an jeden Host und s-sn an umgehängte Slot-Inhalte. LIMIT=tags nutzt statt s-id die volle
// Tag-Liste der Bibliothek (gemessen: deutlich größer).
// Grenze = Inhalt verschachtelter Hosts ([s-id] > *), nicht der Host selbst: Im Shadow DOM stylt die Elternkomponente
// den verschachtelten Host noch (er liegt in ihrem Shadow Tree), nur dessen Inneres nicht (gemessen: fink-empty-state).
const LIMIT = process.env.LIMIT === 'tags' ? `:is(${allTags.map(tagName).join(',')}) > *,[s-sn]` : '[s-id] > *,[s-sn]';
const SLOT_LIMIT = process.env.LIMIT === 'tags' ? `:is(${allTags.map(tagName).join(',')}) > *` : '[s-id] > *';
const kb = (n) => (n / 1024).toFixed(1);
const gz = (b) => kb(zlib.gzipSync(b, { level: 9 }).length);
const br = (b) => kb(zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length);
const strip = (s) => s.replace(/﻿/g, '').replace(/@charset "UTF-8";/g, '');

/** Selektor aus dem Shadow Root in einen @scope-Selektor übersetzen; slotted = Regel gilt Slot-Inhalten. */
function toScope(sel) {
	let s = sel.trim();
	let slotted = false;
	s = s.replace(/::slotted\(((?:[^()]|\([^()]*\))*)\)/g, (_, x) => {
		slotted = true;
		return `:is(${x})[s-sn]`;
	});
	s = s.replace(/:host\(((?:[^()]|\([^()]*\))*)\)/g, ':scope:is($1)').replace(/:host(?![-\w])/g, ':scope');
	return { s, slotted };
}

const blocks = new Map();
const seq = {};
const hoisted = new Set();
function addSheet(tag, css) {
	const root = postcss.parse(strip(css));
	const loose = [];
	root.walkAtRules(/^(font-face|keyframes|-webkit-keyframes)$/, (a) => {
		hoisted.add(a.toString());
		a.remove();
	});
	for (const n of root.nodes) {
		if (n.type === 'atrule' && n.name === 'layer' && n.nodes) {
			const body = n.nodes.map(String).join('');
			const k = `${n.params}|${body}`;
			if (!blocks.has(k)) blocks.set(k, { layer: n.params, body, tags: [] });
			blocks.get(k).tags.push(tag);
			(seq[tag] ??= []).push(k);
		} else if (n.type !== 'comment' && !(n.type === 'atrule' && n.name === 'layer')) {
			// ungelayerte Regeln (Fink-eigene Komponenten): je Sheet ein Block im Pseudo-Layer '' (bleibt ungelayert)
			loose.push(n.toString());
		}
	}
	if (loose.length) {
		const body = loose.join('');
		const k = `${FINK_LAYER}|${body}`;
		if (!blocks.has(k)) blocks.set(k, { layer: FINK_LAYER, body, tags: [] });
		blocks.get(k).tags.push(tag);
		(seq[tag] ??= []).push(k);
	}
}

let themeGlobal = [].concat(theme.GLOBAL).join('\n');
if (VARIANT === 'stufe1') themeGlobal = joinRules(splitRules(themeGlobal).filter((r) => !(isIconRule(r) && !/codicon/.test(r.selector))));
for (const T of kolTags) {
	addSheet(T, base[T]);
	addSheet(T, themeGlobal);
	const t = theme[T.toUpperCase()];
	if (t) addSheet(T, [].concat(t).join('\n'));
}
for (const T of finkTags) addSheet(T, base[T]);

/** Block unter @scope setzen; ::slotted-Regeln in eigenen @scope ohne [s-sn]-Grenze (sie zielen genau darauf). */
function scoped(body, tags) {
	const root = postcss.parse(body);
	const inner = postcss.root();
	const slot = postcss.root();
	for (const n of root.nodes) {
		const c = n.clone();
		let hasSlot = false;
		const fix = (r) => {
			if (/keyframes$/.test(r.parent?.name ?? '')) return;
			const parts = r.selectors.map(toScope);
			if (parts.some((p) => p.slotted)) hasSlot = true;
			r.selector = parts.map((p) => p.s).join(',');
		};
		if (c.type === 'rule') fix(c);
		if (c.type === 'comment') continue;
		if (c.walkRules) c.walkRules(fix);
		(hasSlot ? slot : inner).append(c);
	}
	const root2 = tags.length === 1 ? tagName(tags[0]) : `:is(${tags.map(tagName).join(',')})`;
	let out = '';
	if (inner.nodes.length) out += `@scope (${root2}) to (${LIMIT}){${inner.toString()}}`;
	if (slot.nodes.length) out += `@scope (${root2}) to (${SLOT_LIMIT}){${slot.toString()}}`;
	return out;
}

let out = `${ORDER}\n${[...hoisted].join('\n')}\n`;
let privatized = 0;
for (const L of [...ORDER.slice(7, -1).split(', '), '']) {
	const keys = [...blocks.keys()].filter((k) => blocks.get(k).layer === L);
	if (!keys.length) continue;
	const indeg = new Map(keys.map((k) => [k, 0]));
	const edges = new Map(keys.map((k) => [k, new Set()]));
	for (const s of Object.values(seq)) {
		const l = s.filter((k) => indeg.has(k));
		for (let i = 1; i < l.length; i++)
			if (l[i] !== l[i - 1] && !edges.get(l[i - 1]).has(l[i])) {
				edges.get(l[i - 1]).add(l[i]);
				indeg.set(l[i], indeg.get(l[i]) + 1);
			}
	}
	const q = keys.filter((k) => !indeg.get(k));
	const done = new Set();
	let body = '';
	while (q.length) {
		const k = q.shift();
		done.add(k);
		const b = blocks.get(k);
		body += scoped(b.body, [...new Set(b.tags)]);
		for (const n of edges.get(k)) {
			indeg.set(n, indeg.get(n) - 1);
			if (!indeg.get(n)) q.push(n);
		}
	}
	// Zyklen: Rest je Tag privat in Tag-Reihenfolge (je Tag ein Suffix → Reihenfolge je Tag bleibt erhalten)
	for (const [T, s] of Object.entries(seq))
		for (const k of s.filter((k) => blocks.get(k).layer === L && !done.has(k))) {
			body += scoped(blocks.get(k).body, [T]);
			privatized++;
		}
	out += L ? `@layer ${L}{${body}}\n` : `${body}\n`;
}

const m = transform({ filename: 'theme-ssr.css', code: Buffer.from(out), minify: true, sourceMap: true });
let code = m.code.toString();
const map = JSON.parse(m.map.toString());
const orderKept = code.startsWith('@layer kol-a11y,');
if (!orderKept) {
	code = `${ORDER}\n${code}`;
	map.mappings = `;${map.mappings}`;
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/theme-ssr.min.css`, `${code}\n/*# sourceMappingURL=theme-ssr.min.css.map */`);
fs.writeFileSync(`${OUT}/theme-ssr.min.css.map`, JSON.stringify(map));
const seen = [];
for (const x of code.matchAll(/@layer ([a-z0-9-]+)[{,;]/g)) if (!seen.includes(x[1])) seen.push(x[1]);
console.log(
	JSON.stringify(
		{
			variant: `tag-scope/${VARIANT}/${PREFIX}`,
			blocks: blocks.size,
			privatized,
			orderStatementDroppedByMinifier: !orderKept,
			layerOrder: seen.join(' > '),
			hostLeft: (code.match(/:host/g) || []).length,
			slottedLeft: (code.match(/::slotted/g) || []).length,
			scopeRules: (code.match(/@scope/g) || []).length,
			bundle: {
				minKB: kb(code.length),
				gzKB: gz(Buffer.from(code)),
				brKB: br(Buffer.from(code)),
				mapKB: kb(JSON.stringify(map).length),
			},
		},
		null,
		1,
	),
);
