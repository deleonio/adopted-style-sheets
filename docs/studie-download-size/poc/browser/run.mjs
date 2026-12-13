/**
 * Browser-POC: misst je Variante und Szenario in Chromium mit gedrosseltem Netz (Lighthouse-Mobilprofil: 150 ms RTT,
 * 1,6 Mbit/s) die übertragenen Bytes (gzip vom Server), die Anfragen und die Zeit bis alle Komponenten gestylt und
 * sichtbar sind. Jede Seite wird 3-mal mit leerem Cache geladen; berichtet wird der Median.
 *
 *   node browser/build.mjs && node browser/run.mjs            → browser/results-h1.json (HTTP/1.1)
 *   node browser/build.mjs && H2=1 node browser/run.mjs       → browser/results-h2.json (HTTP/2 über TLS, selbstsigniert)
 */
import fs from 'node:fs';
import http from 'node:http';
import http2 from 'node:http2';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';

// Playwright ist in der Umgebung vorinstalliert (require-Auflösung über NODE_PATH).
const { chromium } = createRequire(import.meta.url)('playwright');

const HERE = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(HERE, 'out');
const RUNS = 3;
const NETWORK = { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };

const H2 = process.env.H2 === '1';
const gz = new Map();
const handler = (req, res) => {
	const file = path.join(OUT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
	if (!file.startsWith(OUT) || !fs.existsSync(file)) return res.writeHead(404).end();
	if (!gz.has(file)) gz.set(file, gzipSync(fs.readFileSync(file), { level: 9 }));
	res.writeHead(200, { 'content-type': file.endsWith('.html') ? 'text/html' : 'text/javascript', 'content-encoding': 'gzip', 'cache-control': 'no-store' });
	res.end(gz.get(file));
};
let server;
if (H2) {
	// Selbstsigniertes Zertifikat nur für den Prüfstand (im Temp-Verzeichnis, nicht im Repository).
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poc-h2-'));
	execFileSync(
		'openssl',
		[
			'req',
			'-x509',
			'-newkey',
			'rsa:2048',
			'-nodes',
			'-subj',
			'/CN=localhost',
			'-days',
			'1',
			'-keyout',
			path.join(dir, 'key.pem'),
			'-out',
			path.join(dir, 'cert.pem'),
		],
		{ stdio: 'ignore' },
	);
	server = http2.createSecureServer({ key: fs.readFileSync(path.join(dir, 'key.pem')), cert: fs.readFileSync(path.join(dir, 'cert.pem')) }, handler);
} else {
	server = http.createServer(handler);
}
await new Promise((resolve) => server.listen(0, resolve));
const base = `${H2 ? 'https://localhost' : 'http://127.0.0.1'}:${server.address().port}`;

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const browser = await chromium.launch();
const results = {};
for (const page of JSON.parse(fs.readFileSync(path.join(OUT, 'pages.json'), 'utf8'))) {
	const runs = [];
	for (let i = 0; i < RUNS; i++) {
		const context = await browser.newContext({ ignoreHTTPSErrors: true });
		const tab = await context.newPage();
		const cdp = await context.newCDPSession(tab);
		await cdp.send('Network.enable');
		await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
		await cdp.send('Network.emulateNetworkConditions', NETWORK);
		await cdp.send('Performance.enable');
		let bytes = 0;
		let requests = 0;
		cdp.on('Network.loadingFinished', (e) => ((bytes += e.encodedDataLength), requests++));
		await tab.goto(`${base}/${page}/index.html`);
		await tab.waitForFunction(() => window.__result, null, { timeout: 60000 });
		const result = await tab.evaluate(() => window.__result);
		const metrics = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
		result.recalcStyleMs = metrics.RecalcStyleDuration * 1000;
		// Die gemeinsame Lib (adopted-style-sheets) und die HTML-Seite zählen in allen Varianten gleich; ausgewiesen wird alles.
		runs.push({ ...result, bytes, requests });
		await context.close();
	}
	results[page] = {
		msToThemed: Math.round(median(runs.map((r) => r.msToThemed))),
		bytes: median(runs.map((r) => r.bytes)),
		requests: median(runs.map((r) => r.requests)),
		recalcStyleMs: +median(runs.map((r) => r.recalcStyleMs)).toFixed(1),
		elements: runs[0].elements,
		adoptedSheetObjects: runs[0].adoptedSheetObjects,
		adoptedSheetRefs: runs[0].adoptedSheetRefs,
	};
	console.log(page, results[page]);
}
await browser.close();
server.close();
fs.writeFileSync(
	path.join(HERE, `results-${H2 ? 'h2' : 'h1'}.json`),
	JSON.stringify({ protocol: H2 ? 'HTTP/2' : 'HTTP/1.1', network: NETWORK, runs: RUNS, results }, null, '\t'),
);
