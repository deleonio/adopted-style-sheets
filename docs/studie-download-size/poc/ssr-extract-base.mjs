// Voraussetzung (in poc/): npm pack @public-ui/hydrate@5.0.0-beta.7 und @stencil/core@4.45.6 nach .packages/ entpacken
// (public-ui-hydrate/package, stencil/package), dann: node ssr-extract-base.mjs .packages/fink-ui-components-0.1.16/package/dist/esm data/ssr-base.json
// Extrahiert die Basis-CSS je Komponenten-Tag aus dem Stencil-ESM-Build (Fink 0.1.16, enthält KoliBri 5.0.0-beta.7).
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
const byTag = {};
let dyn = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
	const src = fs.readFileSync(path.join(dir, f), 'utf8');
	const css = {};
	for (const m of src.matchAll(/const (\w+Css) = \(\) => `((?:[^`\\]|\\.)*)`/g)) {
		if (m[2].includes('${')) dyn++;
		css[m[1]] = m[2].replace(/\\(.)/g, '$1');
	}
	const cls = {};
	for (const m of src.matchAll(/(\w+)\.style = (?:\{\s*default:\s*)?(\w+Css)\(\)/g)) cls[m[1]] = css[m[2]];
	for (const m of src.matchAll(/export \{([^}]*)\}/g))
		for (const p of m[1].split(',')) {
			const [a, b] = p.trim().split(/\s+as\s+/);
			if (b && cls[a] !== undefined) byTag[b.replace(/_/g, '-')] = cls[a];
		}
}
fs.writeFileSync(process.argv[3], JSON.stringify(byTag));
const t = Object.keys(byTag);
console.log('tags', t.length, 'kol', t.filter((x) => x.startsWith('kol-')).length, 'fink', t.filter((x) => x.startsWith('fink-')).length, 'interp', dyn);
console.log('uniqueSheets', new Set(Object.values(byTag)).size, 'rawKB', (Object.values(byTag).join('').length / 1024).toFixed(1));
console.log(t.filter((x) => x.startsWith('kol-')).join(' '));
