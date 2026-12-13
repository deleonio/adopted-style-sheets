/**
 * Gewichtete Vergleichsmatrix (Stand nach Kreuzverhör 2). Punkte 1 (schlecht) bis 5 (gut); jede Bewertung ist an
 * eine Messung (data/results.json, browser/results-h2.json) oder einen Code-Befund gebunden, siehe README.md.
 *
 *   node matrix.mjs   → Markdown-Tabelle auf stdout
 */
export const CRITERIA = [
	['K1', 'Download Einstiegsseite (gzip)', 20],
	['K2', 'Download ganze Sitzung/App (gzip)', 10],
	['K3', 'Zeit bis gestylt (Browser, Slow 4G)', 15],
	['K4', 'Anfragen und Wasserfall-Risiko', 5],
	['K5', 'Laufzeit: geparstes CSS, Style-Recalc', 5],
	['K6', 'Darstellungssicherheit (Kaskade, Icons)', 10],
	['K7', 'Aufwand und Fehlbedienungsrisiko für App-Teams', 10],
	['K8', 'Umsetzungsaufwand Lib/Theme-Build', 5],
	['K9', 'Kompatibilität (Multi-Theme, SSR, Releasekette)', 10],
	['K10', 'Cache-Effizienz bei Theme-Updates', 5],
	['K11', 'Robustheit (Fehlerpfad, Sichtbarkeit)', 5],
];

//           K1 K2 K3 K4 K5 K6 K7 K8 K9 K10 K11
export const SCORES = {
	V0: [1, 3, 2, 5, 1, 5, 5, 5, 5, 2, 5],
	V1: [2, 3, 2, 5, 1, 4, 2, 3, 3, 2, 3],
	V2: [2, 1, 1, 1, 1, 5, 5, 3, 3, 4, 2],
	V3: [3, 4, 3, 5, 3, 4, 4, 4, 4, 2, 5],
	V4I: [4, 5, 4, 5, 4, 4, 4, 3, 4, 2, 5],
	V5: [5, 5, 5, 5, 4, 4, 2, 2, 3, 2, 3],
	V7p: [3, 2, 2, 1, 4, 4, 3, 2, 3, 5, 2],
	V8: [5, 4, 4, 3, 4, 4, 2, 1, 3, 4, 3],
	V9: [3, 2, 3, 3, 4, 4, 5, 1, 1, 4, 3],
};

const total = (scores) => CRITERIA.reduce((acc, [, , weight], i) => acc + (scores[i] * weight) / 100, 0);

if (import.meta.url === `file://${process.argv[1]}`) {
	const variants = Object.keys(SCORES);
	console.log(`| Kriterium | Gewicht | ${variants.join(' | ')} |`);
	console.log(`| --- | ---: | ${variants.map(() => '---:').join(' | ')} |`);
	CRITERIA.forEach(([id, name, weight], i) => console.log(`| ${id} ${name} | ${weight} % | ${variants.map((v) => SCORES[v][i]).join(' | ')} |`));
	console.log(`| **Gewichtete Summe** | 100 % | ${variants.map((v) => `**${total(SCORES[v]).toFixed(2).replace('.', ',')}**`).join(' | ')} |`);
	const ranking = variants.map((v) => [v, total(SCORES[v])]).sort((a, b) => b[1] - a[1]);
	console.log(`\nRang: ${ranking.map(([v, t], i) => `${i + 1}. ${v} (${t.toFixed(2).replace('.', ',')})`).join(' · ')}`);
	// Sensitivität: Gewichte von DX/Kompatibilität (K7, K9) gegen Bytes (K1) verschoben.
	const shifted = (scores, delta) => {
		const w = CRITERIA.map(([, , weight]) => weight);
		w[0] += delta;
		w[6] -= delta / 2;
		w[8] -= delta / 2;
		return scores.reduce((acc, s, i) => acc + (s * w[i]) / 100, 0);
	};
	for (const delta of [-10, 10]) {
		const r = variants.map((v) => [v, shifted(SCORES[v], delta)]).sort((a, b) => b[1] - a[1]);
		console.log(
			`Sensitivität K1 ${delta > 0 ? '+' : ''}${delta} Punkte (K7/K9 je ${-delta / 2}): ${r
				.slice(0, 4)
				.map(([v, t]) => `${v} ${t.toFixed(2).replace('.', ',')}`)
				.join(' · ')}`,
		);
	}
}
