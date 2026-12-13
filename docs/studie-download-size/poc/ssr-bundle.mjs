// POC SSR ohne Shadow DOM (Stand: Arbeitsstand, Abweichungen siehe ssr-diff): EIN globales SSR-CSS-Bundle im Stencil-Scoped-Schema (.sc-<tag>-<mode>[-h|-s]):
// Basis KoliBri + Basis Fink + Fink-Theme, eine Layer-Reihenfolge, Dedup identischer Blöcke, minifiziert + Source-Map.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import postcss from 'postcss';
import { transform } from 'lightningcss';
import { scopeCss } from './.packages/stencil/package/internal/client/shadow-css.js';
import { splitRules, joinRules, isIconRule } from './lib/css-rules.mjs';
const require = createRequire(import.meta.url);
const [OUT, BASE, VARIANT, VARIANT2] = process.argv.slice(2);
const kolH = require('./.packages/public-ui-hydrate/package/dist/index.js');
const finkH = require('./.packages/fink-ui-components-0.1.16/package/dist/hydrate/index.js');
const theme = JSON.parse(fs.readFileSync('./data/fink-map.json', 'utf8'));
const base = JSON.parse(fs.readFileSync(BASE, 'utf8'));
const kolTags = Object.keys(base).filter((t) => t.startsWith('kol-')),
	finkTags = Object.keys(base).filter((t) => t.startsWith('fink-'));
const ORDER = '@layer kol-a11y, kol-global, kol-component, kol-theme-global, kol-theme-component, kol-forced-colors, kol-theme-forced-colors;';
const clean = (s) =>
	s
		.replace(/﻿/g, '')
		.replace(/\/\*!@[\s\S]*?\*\//g, '')
		.replace(/@charset "UTF-8";/g, '')
		.replace(/@layer [a-z0-9-]+(?:,\s*[a-z0-9-]+)+;/g, '');
const minify = (code) => transform({ filename: 'theme-ssr.css', code: Buffer.from(code), minify: true, sourceMap: true });
const kb = (n) => (n / 1024).toFixed(1),
	gz = (b) => kb(zlib.gzipSync(b, { level: 9 }).length),
	br = (b) => kb(zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length);

async function ssrStyles(h, list) {
	const r = await h.renderToString(`<html><head></head><body>${list.map((t) => `<${t}></${t}>`).join('')}</body></html>`, {
		serializeShadowRoot: 'scoped',
		fullDocument: true,
	});
	const m = new Map();
	for (const x of r.html.matchAll(/<style sty-id="([^"]+)"[^>]*>([\s\S]*?)<\/style>/g)) m.set(x[1], x[2]);
	return m;
}
const kolSsr = await ssrStyles(kolH, kolTags),
	finkSsr = await ssrStyles(finkH, finkTags);

// Prüfung: Stencils scopeCss (direkt) == Stencils SSR-Ausgabe je kol-Tag
const norm = (c) => transform({ filename: 'x.css', code: Buffer.from(clean(c)), minify: true }).code.toString();
let same = 0;
for (const T of kolTags) if (norm(scopeCss(base[T], `sc-${T}-default`, false)) === norm(kolSsr.get(`sc-${T}-default`) ?? '')) same++;
console.log(`scopeCss == SSR-Ausgabe: ${same}/${kolTags.length}`);

// Blöcke je Tag sammeln (Basis + Theme), Scope-Klasse durch Platzhalter ersetzen → gleiche Blöcke über Tags gruppierbar
const PH = 'sc-PH';
const seq = {};
const blocks = new Map();
const loose = new Set();
function addSheet(T, css) {
	const root = postcss.parse(clean(scopeCss(css.replace(/^﻿/, ''), PH, false)));
	for (const n of root.nodes) {
		if (n.type === 'atrule' && n.name === 'layer' && n.nodes) {
			const k = n.params + '|' + n.nodes.map(String).join('');
			if (!blocks.has(k)) blocks.set(k, { layer: n.params, body: n.nodes.map(String).join(''), tags: [] });
			blocks.get(k).tags.push(T);
			(seq[T] ??= []).push(k);
		} else if (n.type !== 'comment') loose.add(n.toString());
	}
}
let themeGlobal = [].concat(theme.GLOBAL).join('\n').replace(/^﻿/, '');
if (VARIANT === 'stufe1') themeGlobal = joinRules(splitRules(themeGlobal).filter((r) => !(isIconRule(r) && !/codicon/.test(r.selector))));
for (const T of kolTags) {
	addSheet(T, base[T]);
	addSheet(T, themeGlobal);
	const t = theme[T.toUpperCase()];
	if (t) addSheet(T, [].concat(t).join('\n'));
}
const scopeOf = (tags) =>
	tags.length === 1
		? { i: `.sc-${tags[0]}-default`, h: `.sc-${tags[0]}-default-h`, s: `.sc-${tags[0]}-default-s` }
		: {
				i: `:is(${tags.map((t) => `.sc-${t}-default`).join(',')})`,
				h: `:is(${tags.map((t) => `.sc-${t}-default-h`).join(',')})`,
				s: `:is(${tags.map((t) => `.sc-${t}-default-s`).join(',')})`,
			};
const rescopeFlat = (body, tags) => {
	const s = scopeOf(tags);
	return body
		.replace(/\.sc-PH-h/g, s.h)
		.replace(/\.sc-PH-s/g, s.s)
		.replace(/\.sc-PH/g, s.i);
};
// Nesting: Läufe von Regeln, deren Selektoren alle die interne Scope-Klasse tragen, unter `:is(Liste){ &… }` (Spezifität wie Liste = 0,1,0)
const NEST = VARIANT2 !== 'flat';
const internalRe = /\.sc-PH(?![-\w])/;
const canNest = (node) => {
	if (node.type === 'rule') return /keyframes$/.test(node.parent?.name ?? '') || node.selectors.every((x) => internalRe.test(x));
	if (node.type === 'atrule' && /keyframes$|font-face/.test(node.name)) return false;
	if (node.type === 'atrule' && node.nodes) return node.nodes.every(canNest);
	return false;
};
function rescope(body, tags) {
	if (!NEST || tags.length === 1) return rescopeFlat(body, tags);
	const sc = scopeOf(tags);
	const root = postcss.parse(body);
	let out = '',
		run = '';
	const flush = () => {
		if (run) {
			out += `${sc.i}{${run}}`;
			run = '';
		}
	};
	for (const n of root.nodes) {
		if (canNest(n)) {
			const c = n.clone();
			const fix = (r) => {
				if (/keyframes$/.test(r.parent?.name ?? '')) return;
				r.selector = r.selector
					.replace(/\.sc-PH-h/g, sc.h)
					.replace(/\.sc-PH-s/g, sc.s)
					.replace(/\.sc-PH(?![-\w])/g, '&');
			};
			if (c.type === 'rule') fix(c);
			c.walkRules(fix);
			if (c.type === 'rule') run += c.toString();
			else run += c.toString();
		} else {
			flush();
			out += rescopeFlat(n.toString(), tags);
		}
	}
	flush();
	return out;
}

const LAYERS = ORDER.slice(7, -1).split(', ');
let out = [...loose].join('\n') + '\n';
let privatized = 0;
for (const L of LAYERS) {
	const keys = [...blocks.keys()].filter((k) => blocks.get(k).layer === L);
	if (!keys.length) continue;
	const indeg = new Map(keys.map((k) => [k, 0])),
		edges = new Map(keys.map((k) => [k, new Set()]));
	for (const s of Object.values(seq)) {
		const l = s.filter((k) => indeg.has(k));
		for (let i = 1; i < l.length; i++)
			if (l[i] !== l[i - 1] && !edges.get(l[i - 1]).has(l[i])) {
				edges.get(l[i - 1]).add(l[i]);
				indeg.set(l[i], indeg.get(l[i]) + 1);
			}
	}
	const q = keys.filter((k) => !indeg.get(k)),
		done = new Set();
	let body = '';
	while (q.length) {
		const k = q.shift();
		done.add(k);
		const b = blocks.get(k);
		body += rescope(b.body, [...new Set(b.tags)]);
		for (const n of edges.get(k)) {
			indeg.set(n, indeg.get(n) - 1);
			if (!indeg.get(n)) q.push(n);
		}
	}
	// Zyklen: Rest je Tag privat in Tag-Reihenfolge (ist je Tag ein Suffix → Reihenfolge je Tag bleibt erhalten)
	for (const [T, s] of Object.entries(seq))
		for (const k of s.filter((k) => blocks.get(k).layer === L && !done.has(k))) {
			body += rescope(blocks.get(k).body, [T]);
			privatized++;
		}
	out += `@layer ${L}{${body}}\n`;
}
out += [...finkSsr.values()].map(clean).join('\n'); // Fink-eigene Komponenten: exakt Stencils SSR-Ausgabe (unlayered wie im Original)
const m = minify(ORDER + '\n' + out);
let code = m.code.toString();
const orderKept = code.startsWith('@layer kol-a11y,');
const map = JSON.parse(m.map.toString());
if (!orderKept) {
	code = ORDER + '\n' + code;
	map.mappings = ';' + map.mappings;
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/theme-ssr.min.css`, code + `\n/*# sourceMappingURL=theme-ssr.min.css.map */`);
fs.writeFileSync(`${OUT}/theme-ssr.min.css.map`, JSON.stringify(map));
const seen = [];
for (const x of code.matchAll(/@layer ([a-z0-9-]+)[{,;]/g)) if (!seen.includes(x[1])) seen.push(x[1]);
const naive = minify(ORDER + [...kolSsr.values(), ...finkSsr.values()].map(clean).join('\n')).code;
console.log(
	JSON.stringify(
		{
			variant: VARIANT,
			blocks: blocks.size,
			privatized,
			orderStatementDroppedByMinifier: !orderKept,
			layerOrder: seen.join(' > '),
			phLeft: (code.match(/sc-PH/g) || []).length,
			hostLeft: (code.match(/:host/g) || []).length,
			slottedLeft: (code.match(/::slotted/g) || []).length,
			bundle: { minKB: kb(code.length), gzKB: gz(Buffer.from(code)), brKB: br(Buffer.from(code)), mapKB: kb(JSON.stringify(map).length) },
			baseOnlyNoDedup: { minKB: kb(naive.length), gzKB: gz(naive), brKB: br(naive) },
		},
		null,
		1,
	),
);
