import { buildFragments, verify } from '../lib/fragments.mjs';
import fs from 'node:fs';
const map = JSON.parse(fs.readFileSync('data/fink-map.json', 'utf8'));
for (const min of [0, 256, 1024, 2048]) {
	console.time('b' + min);
	const r = buildFragments(map, { minFragmentBytes: min });
	console.timeEnd('b' + min);
	const shared = [...r.sheets.keys()].filter((k) => !k.includes('#'));
	let bytes = 0;
	for (const v of r.sheets.values()) bytes += v.length;
	const avg = Object.values(r.keys).reduce((a, l) => a + l.length, 0) / Object.keys(r.keys).length;
	console.log({
		min,
		sheets: r.sheets.size,
		shared: shared.length,
		bytes,
		avgSheetsPerKey: avg.toFixed(1),
		maxSheets: Math.max(...Object.values(r.keys).map((l) => l.length)),
		verifyProblems: verify(r),
	});
}
