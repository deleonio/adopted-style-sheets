import fs from 'node:fs';
import { buildFragments } from '../lib/fragments.mjs';
import { joinRules, splitRules, withIconSubset } from '../lib/css-rules.mjs';
import { sizes } from '../lib/sizes.mjs';
import { FINK_CODICONS } from '../scenarios.mjs';
const MAP = JSON.parse(fs.readFileSync('data/fink-map.json', 'utf8'));
const f = buildFragments(MAP, { minFragmentBytes: 1024 });
const keys = Object.keys(MAP).filter((k) => k !== 'GLOBAL' && k !== 'PROPERTIES');
const g = joinRules(withIconSubset(splitRules(MAP.GLOBAL), FINK_CODICONS));
const ids = [...f.sheets.keys()];
const v = (s) => 's' + ids.indexOf(s);
// Form A: string[] (braucht Lib-Unterstützung für Fragmente)
const a = `const S=${JSON.stringify(Object.fromEntries(ids.map((s) => [v(s), f.sheets.get(s)])))};export default {GLOBAL:${JSON.stringify(g)},${keys.map((k) => `${JSON.stringify(k)}:[${f.keys[k].map((s) => 'S.' + v(s)).join(',')}]`).join(',')}};`;
// Form B: zur Laufzeit verkettet (läuft mit adopted-style-sheets 1.2 unverändert)
const b = `const S=${JSON.stringify(Object.fromEntries(ids.map((s) => [v(s), f.sheets.get(s)])))};export default {GLOBAL:${JSON.stringify(g)},${keys.map((k) => `${JSON.stringify(k)}:${f.keys[k].map((s) => 'S.' + v(s)).join('+')}`).join(',')}};`;
console.log('A string[]', sizes(Buffer.from(a)), 'B joined', sizes(Buffer.from(b)));
// Laufzeit B: Verkettung gleicher Fragmente → geparstes CSS wie V3 (je Komponente vollständig)
