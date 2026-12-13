// POC SSR ohne Shadow DOM: Slot-Inhalt der App (p in Card/Akkordeon) – berechnete Styles SSR (A) vs. Client (B).
// Aufruf (in poc/, nach ssr-compare.mjs): node ssr-slot.mjs <bundle.css>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const FINK = path.resolve('.packages/fink-ui-components-0.1.16/package/dist/fink');
const BUNDLE = process.argv[2];
const srv = http
	.createServer((q, r) => {
		const u = decodeURI(q.url.split('?')[0]);
		const f =
			u === '/bundle.css'
				? BUNDLE
				: u.startsWith('/kolicons.')
					? path.join(FINK, 'assets/icon-fonts/kolicons', path.basename(u))
					: u.startsWith('/fink/')
						? path.join(FINK, u.slice(6))
						: path.join('ssr-out', u);
		fs.readFile(f, (e, d) => {
			if (e) {
				r.writeHead(404);
				return r.end();
			}
			r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' });
			r.end(d);
		});
	})
	.listen(0);
const b = await chromium.launch();
const P = ['display', 'margin', 'padding', 'font-size', 'font-weight', 'line-height', 'color', 'font-family'];
const res = {};
for (const p of ['a', 'b']) {
	const page = await b.newPage();
	await page.goto(`http://localhost:${srv.address().port}/${p}.html`, { waitUntil: 'networkidle' });
	await page.waitForTimeout(p === 'b' ? 2500 : 300);
	res[p] = await page.evaluate(
		(P) =>
			['card', 'accordion'].map((t) => {
				const e = document.querySelector(`kol-${t} p, fink-${t} p`);
				const c = getComputedStyle(e);
				return t + ' ' + P.map((k) => k + '=' + c.getPropertyValue(k)).join('; ');
			}),
		P,
	);
	await page.close();
}
await b.close();
srv.close();
for (let i = 0; i < 2; i++) console.log(res.a[i] === res.b[i] ? 'gleich: ' + res.a[i] : 'ABWEICHUNG\n A ' + res.a[i] + '\n B ' + res.b[i]);
