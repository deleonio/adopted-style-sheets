/**
 * Erzeugt die Ergebnistabellen des Reports aus den Rohdaten (data/results.json, browser/results-h1.json, -h2.json).
 *
 *   node tables.mjs   → Markdown auf stdout
 */
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const R = JSON.parse(fs.readFileSync(path.join(HERE, 'data/results.json'), 'utf8'));
const B = Object.fromEntries(['h1', 'h2'].map((p) => [p, JSON.parse(fs.readFileSync(path.join(HERE, `browser/results-${p}.json`), 'utf8'))]));
const kb = (b) => (b / 1024).toFixed(1).replace('.', ',');
const pct = (a, b) => (a === b ? '±0 %' : `${a < b ? '−' : '+'}${Math.abs(Math.round(((a - b) / b) * 100))} %`);
const SIDS = ['S1', 'S2', 'S3', 'S4', 'S5'];

const bytesTable = (round, metric, title) => {
	console.log(`\n### ${title}\n`);
	console.log(`| Variante | ${SIDS.join(' | ')} |`);
	console.log(`| --- | ${SIDS.map(() => '---:').join(' | ')} |`);
	for (const vid of Object.keys(round.scenarios.S1.variants)) {
		const cells = SIDS.map((sid) => {
			const v = round.scenarios[sid].variants[vid][metric];
			const base = round.scenarios[sid].variants.V0[metric];
			return `${kb(v.gzip)} (${pct(v.gzip, base.gzip)}) · ${v.requests}×`;
		});
		console.log(`| ${vid} | ${cells.join(' | ')} |`);
	}
};
bytesTable(R.r0, 'pageLoad', 'R0 · Seitenaufruf, gzip KB (Δ ggü. V0) · Anfragen');
bytesTable(R.r1, 'pageLoad', 'R1 · Seitenaufruf, gzip KB (Δ ggü. V0) · Anfragen');
bytesTable(R.r1, 'session', 'R1 · ganze Sitzung (alle Seiten der App besucht), gzip KB · Anfragen');

console.log('\n### R1 · Seitenaufruf, Brotli KB (Δ ggü. V0) und geparstes CSS KB\n');
console.log(`| Variante | ${SIDS.join(' | ')} |`);
console.log(`| --- | ${SIDS.map(() => '---:').join(' | ')} |`);
for (const vid of Object.keys(R.r1.scenarios.S1.variants)) {
	console.log(
		`| ${vid} | ${SIDS.map((sid) => {
			const v = R.r1.scenarios[sid].variants[vid];
			const base = R.r1.scenarios[sid].variants.V0;
			return `${kb(v.pageLoad.brotli)} (${pct(v.pageLoad.brotli, base.pageLoad.brotli)}) · CSS ${kb(v.parsedCss)}`;
		}).join(' | ')} |`,
	);
}

for (const [p, label] of [
	['h2', 'HTTP/2'],
	['h1', 'HTTP/1.1'],
]) {
	console.log(`\n### Browser (${label}) · ms bis alle Komponenten gestylt und sichtbar · übertragene KB · Anfragen · Style-Recalc ms\n`);
	const variants = [...new Set(Object.keys(B[p].results).map((k) => k.split('/')[0]))];
	console.log(`| Variante | ${SIDS.join(' | ')} |`);
	console.log(`| --- | ${SIDS.map(() => '---:').join(' | ')} |`);
	for (const vid of variants) {
		console.log(
			`| ${vid} | ${SIDS.map((sid) => {
				const v = B[p].results[`${vid}/${sid}`];
				return `${v.msToThemed} ms · ${kb(v.bytes)} · ${v.requests}× · ${String(v.recalcStyleMs).replace('.', ',')}`;
			}).join(' | ')} |`,
		);
	}
}

console.log('\n### Sensitivität Kompressionsstufe (S2, Summe aller Chunks, KB)\n');
const levels = Object.keys(R.sensitivity.compression.V0);
console.log(`| Variante | ${levels.join(' | ')} |`);
console.log(`| --- | ${levels.map(() => '---:').join(' | ')} |`);
for (const [vid, row] of Object.entries(R.sensitivity.compression))
	console.log(`| ${vid} | ${levels.map((l) => `${kb(row[l])} (${pct(row[l], R.sensitivity.compression.V0[l])})`).join(' | ')} |`);

console.log('\n### Sensitivität Mindestgröße gemeinsamer Fragmente\n');
console.log('| Mindestgröße | Sheets gesamt | davon geteilt | V7 S2 gzip KB · Anfragen | V7 S5 gzip KB · Anfragen | V4I S5 gzip KB |');
console.log('| ---: | ---: | ---: | ---: | ---: | ---: |');
for (const [min, r] of Object.entries(R.sensitivity.minFragment))
	console.log(
		`| ${min} B | ${r.sheets} | ${r.shared} | ${kb(r.V7_S2.gzip)} · ${r.V7_S2.requests} | ${kb(r.V7_S5.gzip)} · ${r.V7_S5.requests} | ${kb(r.V4I_S5.gzip)} |`,
	);
