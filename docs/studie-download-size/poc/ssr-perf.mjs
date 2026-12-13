// POC SSR ohne Shadow DOM: Browser-Kosten des globalen Bundles (Chromium, CPU 4× gedrosselt, kein Netz-Throttling).
// Misst je Seitenaufruf: Summe ParseAuthorStyleSheet, Summe UpdateLayoutTree (Style-Recalc), FCP. Median aus RUNS Läufen.
// Seiten: A = SSR-Markup + Bundle (ohne JS), B = Fink im Client (Shadow DOM + adoptierte Theme-Sheets).
// Aufruf (in poc/, nach ssr-compare.mjs): node ssr-perf.mjs ssr-out <bundle-dir> [<bundle-dir> …]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [WEB, ...BUNDLES] = process.argv.slice(2);
const RUNS = Number(process.env.RUNS ?? 5);
const CPU = Number(process.env.CPU ?? 4);
const FINK = path.resolve('.packages/fink-ui-components-0.1.16/package/dist/fink');
let bundle = '';
const srv = http
	.createServer((q, r) => {
		const u = decodeURI(q.url.split('?')[0]);
		const f =
			u === '/bundle.css'
				? bundle
				: u.startsWith('/kolicons.')
					? path.join(FINK, 'assets/icon-fonts/kolicons', path.basename(u))
					: u.startsWith('/fink/')
						? path.join(FINK, u.slice(6))
						: path.join(WEB, u);
		fs.readFile(f, (e, d) => {
			if (e) {
				r.writeHead(404);
				return r.end();
			}
			const type = f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8';
			r.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
			r.end(d);
		});
	})
	.listen(0);
const port = srv.address().port;
const browser = await chromium.launch();
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

async function run(pageName) {
	const page = await browser.newPage({ viewport: { width: 700, height: 900 } });
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
	await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'] });
	await page.goto(`http://localhost:${port}/${pageName}.html`, { waitUntil: 'load' });
	// „Fertig gestylt“: A = FCP (das erste Bild ist schon vollständig gestylt); B = alle 12 Komponenten mit Shadow Root und sichtbar
	const ready =
		pageName === 'b'
			? await page.evaluate(
					() =>
						new Promise((res) => {
							const tick = () => {
								const hosts = [...document.querySelectorAll('main *')].filter((e) => e.shadowRoot);
								if (hosts.length >= 12 && hosts.every((h) => getComputedStyle(h).visibility === 'visible')) res(performance.now());
								else requestAnimationFrame(tick);
							};
							tick();
						}),
				)
			: null;
	await page.waitForTimeout(500);
	const fcp = await page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? NaN);
	const trace = JSON.parse((await browser.stopTracing()).toString());
	await page.close();
	const sum = (name) => trace.traceEvents.filter((e) => e.name === name && e.ph === 'X').reduce((s, e) => s + (e.dur ?? 0), 0) / 1000;
	return { parse: sum('ParseAuthorStyleSheet'), recalc: sum('UpdateLayoutTree'), fcp, ready: ready ?? fcp };
}

const rows = [];
for (const dir of BUNDLES) {
	bundle = path.join(dir, 'theme-ssr.min.css');
	const r = [];
	for (let i = 0; i < RUNS; i++) r.push(await run('a'));
	rows.push({ seite: `A SSR + ${path.basename(dir)}`, kb: (fs.statSync(bundle).size / 1024).toFixed(1), r });
}
const rb = [];
for (let i = 0; i < RUNS; i++) rb.push(await run('b'));
rows.push({ seite: 'B Client (Shadow DOM)', kb: '–', r: rb });
await browser.close();
srv.close();
console.log(`Chromium ${browser.version()}, CPU-Drosselung ${CPU}×, Median aus ${RUNS} Läufen (ms)`);
console.log('| Seite | Bundle min (KB) | Parse CSS | Style-Recalc | FCP | Fertig gestylt |');
console.log('|---|---|---|---|---|---|');
for (const x of rows)
	console.log(
		`| ${x.seite} | ${x.kb} | ${median(x.r.map((y) => y.parse)).toFixed(1)} | ${median(x.r.map((y) => y.recalc)).toFixed(1)} | ${median(x.r.map((y) => y.fcp)).toFixed(0)} | ${median(x.r.map((y) => y.ready)).toFixed(0)} |`,
	);
