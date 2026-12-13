// POC SSR ohne Shadow DOM (Stand: Arbeitsstand, Abweichungen siehe ssr-diff): berechnete Styles SSR(A, light DOM) vs. Client(B, Shadow DOM) je Komponente, parallel über die Baumstruktur.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [WEB, BUNDLE] = process.argv.slice(2);
const FINK = path.resolve('.packages/fink-ui-components-0.1.16/package/dist/fink');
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
						: path.join(WEB, u);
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
const port = srv.address().port;
const browser = await chromium.launch();
const PROPS = [
	'display',
	'position',
	'width',
	'height',
	'margin',
	'padding',
	'text-align',
	'font-size',
	'font-weight',
	'line-height',
	'color',
	'background-color',
	'border',
	'visibility',
	'opacity',
	'gap',
	'flex-direction',
	'grid-template-columns',
	'justify-content',
	'align-items',
	'overflow',
];
async function snap(p) {
	const page = await browser.newPage({ viewport: { width: 700, height: 900 } });
	await page.goto(`http://localhost:${port}/${p}.html`, { waitUntil: 'networkidle' });
	await page.waitForTimeout(p === 'b' ? 2500 : 300);
	// SKIP_SLOT_ATTR=1: Elemente mit slot-Attribut (nicht umgehängte benannte Slots, siehe kol-tabs) nicht vergleichen
	await page.evaluate((v) => {
		globalThis.__SKIP_SLOT = v;
	}, process.env.SKIP_SLOT_ATTR === '1');
	const r = await page.evaluate((PROPS) => {
		const out = [];
		const walk = (el, pathStr, acc) => {
			const cs = getComputedStyle(el);
			acc.push({
				path: pathStr,
				tag: el.tagName.toLowerCase(),
				cls: (el.getAttribute('class') || '')
					.split(/\s+/)
					.filter((c) => c && !c.startsWith('sc-') && c !== 'hydrated')
					.join('.'),
				st: Object.fromEntries(PROPS.map((k) => [k, cs.getPropertyValue(k)])),
			});
			const kids = [...(el.shadowRoot ? el.shadowRoot.children : el.children)].filter(
				(k) => !['STYLE', 'SLOT', 'TEMPLATE'].includes(k.tagName) && !k.hasAttribute('s-sn') && !(globalThis.__SKIP_SLOT && k.hasAttribute('slot')),
			); // s-sn: Slot-Inhalt der App (in B nicht im Shadow Tree), separat geprüft (ssr-slot.mjs)
			kids.forEach((k, i) => walk(k, pathStr + '/' + i, acc));
		};
		for (const host of document.querySelectorAll('main > *, main > div > *')) {
			if (!/^(KOL|FINK)-/.test(host.tagName)) continue;
			const acc = [];
			walk(host, host.tagName.toLowerCase().replace(/^fink-/, 'kol-'), acc);
			out.push(acc);
		}
		return out;
	}, PROPS);
	await page.close();
	return r;
}
const A = await snap('a'),
	B = await snap('b');
await browser.close();
srv.close();
const perComp = {};
let total = 0,
	diffEls = 0;
const report = [];
for (let c = 0; c < Math.min(A.length, B.length); c++) {
	const a = A[c],
		b = B[c];
	const name = a[0].path;
	let compDiff = 0;
	if (a.length !== b.length) report.push(`${name}: Knotenanzahl A=${a.length} B=${b.length}`);
	for (let i = 0; i < Math.min(a.length, b.length); i++) {
		total++;
		const d = PROPS.filter((k) => a[i].st[k] !== b[i].st[k]);
		if (d.length) {
			diffEls++;
			compDiff++;
			perComp[name] = compDiff;
			if (compDiff <= 3)
				report.push(
					`${name} ${a[i].tag}.${a[i].cls} | ` +
						d
							.map((k) => `${k}: A=${a[i].st[k]} B=${b[i].st[k]}`)
							.join('; ')
							.slice(0, 300),
				);
		}
	}
}
console.log(`Elemente verglichen: ${total}, mit Abweichung: ${diffEls}`);
if (diffEls) console.log('je Komponente:', JSON.stringify(perComp));
report.forEach((x) => console.log(x));
