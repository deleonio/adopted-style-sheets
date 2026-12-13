/**
 * Nachmessungen zu Stufe 1 (Theme-Build ohne Lib-Änderung), ganzes Fink-Theme, ein Chunk:
 *
 *   A  Fragmente als Listen (string[]) – braucht adopted-style-sheets mit Fragment-Unterstützung (POC in diesem Branch)
 *   B  Fragmente zur Laufzeit verkettet (`S.f1 + S.f7`) – läuft mit adopted-style-sheets 1.2 unverändert
 *   C  wie B, aber kompatibler Icon-Standard: Font Awesome als Opt-in, Codicons vollständig
 *
 *   node stufe1.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

import { isIconRule, joinRules, splitRules, withIconSubset } from './lib/css-rules.mjs';
import { buildFragments } from './lib/fragments.mjs';
import { sizes } from './lib/sizes.mjs';
import { FINK_CODICONS } from './scenarios.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const MAP = JSON.parse(fs.readFileSync(path.join(HERE, 'data/fink-map.json'), 'utf8'));
const frag = buildFragments(MAP, { minFragmentBytes: 1024 });
const keys = Object.keys(MAP).filter((k) => k !== 'GLOBAL' && k !== 'PROPERTIES');
const ids = [...frag.sheets.keys()];
const ref = (s) => `S.s${ids.indexOf(s)}`;
const constants = `const S=${JSON.stringify(Object.fromEntries(ids.map((s) => [`s${ids.indexOf(s)}`, frag.sheets.get(s)])))};`;
const rules = splitRules(MAP.GLOBAL);
const subsetGlobal = joinRules(withIconSubset(rules, FINK_CODICONS));
const codiconGlobal = joinRules(rules.filter((r) => !isIconRule(r) || /codicon/.test(r.selector)));

const build = (global, join) =>
	`${constants}export default {GLOBAL:${JSON.stringify(global)},${keys.map((k) => `${JSON.stringify(k)}:${join(frag.keys[k].map(ref))}`).join(',')}};`;
const kb = (b) => (b / 1024).toFixed(1).replace('.', ',');
const base = sizes(Buffer.from(`export default ${JSON.stringify(MAP)};`));
const rows = {
	'V0 Status quo': base,
	'A Listen, Codicon-Subset': sizes(Buffer.from(build(subsetGlobal, (refs) => `[${refs.join(',')}]`))),
	'B verkettet, Codicon-Subset': sizes(Buffer.from(build(subsetGlobal, (refs) => refs.join('+')))),
	'C verkettet, Codicons voll, FA Opt-in': sizes(Buffer.from(build(codiconGlobal, (refs) => refs.join('+')))),
};
console.log('| Form | roh KB | gzip KB | Brotli KB |\n| --- | ---: | ---: | ---: |');
for (const [name, s] of Object.entries(rows)) {
	const d = (a, b) => `${Math.round(((a - b) / b) * 100)} %`;
	console.log(`| ${name} | ${kb(s.raw)} | ${kb(s.gzip)} (${d(s.gzip, base.gzip)}) | ${kb(s.brotli)} (${d(s.brotli, base.brotli)}) |`);
}
