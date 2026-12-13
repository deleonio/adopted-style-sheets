// POC SSR ohne Shadow DOM (Stand: Arbeitsstand, Abweichungen siehe ssr-diff): Seite A = Stencil-scoped SSR-Markup + NUR globales Bundle (kein JS); Seite B = Client-Rendering (Shadow DOM + adopted Theme).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [WEB, BUNDLE] = process.argv.slice(2);
const FINK = path.resolve('.packages/fink-ui-components-0.1.16/package/dist/fink');
const kolH = require('./.packages/public-ui-hydrate/package/dist/index.js');
const finkH = require('./.packages/fink-ui-components-0.1.16/package/dist/hydrate/index.js');
// Erweiterung: Muster, die die ersten 10 Komponenten nicht abdecken – @container (kol-tabs, fink-stat-card),
// :dir() (kol-combobox), @supports (kol-meter), ::backdrop (kol-dialog, geschlossen: ohne JS nicht zu öffnen),
// Fink-eigene Komponenten (fink-chip, fink-stepper, fink-empty-state). SMALL=1 → nur die ersten 10.
const EXTRA = `<kol-tabs _label="Reiter" _tabs='[{"_label":"Erster"},{"_label":"Zweiter"}]'><p slot="tab-0">Inhalt 1</p><p slot="tab-1">Inhalt 2</p></kol-tabs>
<kol-combobox _label="Anrede" _suggestions="['Herr','Frau','Firma']" _value="Herr"></kol-combobox>
<kol-meter _label="Speicher" _value="0.5"></kol-meter>
<kol-dialog _label="Dialog"><p>Dialoginhalt</p></kol-dialog>
<fink-stat-card _label="Umsatz" _value="1.234 €"></fink-stat-card>
<fink-chip _label="Chip"></fink-chip>
<fink-stepper _label="Schritte" _steps='["Eins","Zwei","Drei"]'></fink-stepper>
<fink-empty-state _heading="Keine Einträge"></fink-empty-state>
`;
const BODY = `<main style="padding:16px;display:grid;gap:12px;max-width:640px">
<kol-heading _label="Überschrift" _level="2"></kol-heading>
<div><kol-button _label="Primär" _variant="primary"></kol-button> <kol-button _label="Sekundär" _variant="secondary"></kol-button> <kol-button _label="Deaktiviert" _disabled></kol-button></div>
<kol-input-text _label="Name" _hint="Hinweistext" _required></kol-input-text>
<kol-input-checkbox _label="Einverstanden"></kol-input-checkbox>
<kol-select _label="Auswahl" _options='[{"label":"Eins","value":1},{"label":"Zwei","value":2}]'></kol-select>
<kol-alert _type="info" _variant="card" _label="Hinweis">Alert-Inhalt</kol-alert>
<kol-card _label="Karte"><p>Slot-Inhalt in der Karte</p></kol-card>
<kol-badge _label="Badge"></kol-badge> <kol-link _label="Ein Link" _href="#"></kol-link>
<kol-accordion _label="Akkordeon"><p>Inhalt</p></kol-accordion>
${process.env.SMALL === '1' ? '' : EXTRA}</main>`;
// Layer-Reihenfolge als allererstes CSS im Dokument: fink.css importiert kolicons/style.css mit `@layer kol-component`
// und würde sonst kol-component an die unterste Stelle setzen (gemessen, siehe Report).
const ORDER_FIRST = process.env.ORDER_FIRST !== '0';
const LAYER_ORDER =
	'<style>@layer kol-a11y, kol-global, kol-component, kol-theme-global, kol-theme-component, kol-forced-colors, kol-theme-forced-colors;</style>';
const head = (extra, ssr = false) =>
	`<!doctype html><html lang="de"><head><meta charset="utf-8">${ssr && ORDER_FIRST ? LAYER_ORDER : ''}<link rel="stylesheet" href="/fink/fink.css">${extra}</head><body>`;
// Zwei Durchläufe wie Finks SSR-Wrapper: erst Fink-eigene Komponenten, dann KoliBri – beide im Light DOM ('scoped')
// PREFIX=fink: KoliBri wie in Finks SSR über setTagTransformer als fink-* rendern (realistisch für Fink).
const PREFIX = process.env.PREFIX ?? 'kol';
if (PREFIX !== 'kol') kolH.setTagTransformer((t) => t.replace(/^kol-/, `${PREFIX}-`));
const BODY_A = PREFIX === 'kol' ? BODY : BODY.replace(/<(\/?)kol-/g, `<$1${PREFIX}-`);
const ownPass = await finkH.renderToString(head('', true) + BODY_A + '</body></html>', { serializeShadowRoot: 'scoped', fullDocument: true });
const ssr = await kolH.renderToString(ownPass.html, { serializeShadowRoot: 'scoped', fullDocument: true });
const tokens = fs.readFileSync(path.join(FINK, 'tokens.css'), 'utf8');
let a = ssr.html
	.replace(/<style sty-id="[^"]*"[^>]*>[\s\S]*?<\/style>/g, '')
	.replace('</head>', `<style>${tokens}</style><link rel="stylesheet" href="/bundle.css"></head>`);
fs.writeFileSync(`${WEB}/a.html`, a);
fs.writeFileSync(`${WEB}/b.html`, head(`<script type="module" src="/fink/fink.esm.js"></script>`) + BODY.replace(/<(\/?)kol-/g, '<$1fink-') + '</body></html>');
const srv = http
	.createServer((q, r) => {
		const u = decodeURI(q.url.split('?')[0]);
		let f =
			u === '/bundle.css'
				? BUNDLE
				: u.startsWith('/kolicons.')
					? path.join(FINK, 'assets', 'icon-fonts', 'kolicons', path.basename(u))
					: u.startsWith('/fink/')
						? path.join(FINK, u.slice(6))
						: path.join(WEB, u);
		fs.readFile(f, (e, d) => {
			if (e) {
				r.writeHead(404);
				return r.end();
			}
			r.writeHead(200, {
				'content-type': f.endsWith('.js')
					? 'text/javascript'
					: f.endsWith('.css')
						? 'text/css'
						: f.endsWith('.html')
							? 'text/html; charset=utf-8'
							: 'application/octet-stream',
			});
			r.end(d);
		});
	})
	.listen(0);
const port = srv.address().port;
const browser = await chromium.launch();
const res = {};
for (const p of ['a', 'b']) {
	const page = await browser.newPage({ viewport: { width: 700, height: 900 }, deviceScaleFactor: 1 });
	const errs = [];
	page.on('response', (r) => r.status() >= 400 && errs.push(r.status() + ' ' + r.url().replace(/^http:\/\/localhost:\d+/, '')));
	page.on('pageerror', (e) => errs.push(e.message));
	await page.goto(`http://localhost:${port}/${p}.html`, { waitUntil: 'networkidle' });
	await page.waitForTimeout(p === 'b' ? 2500 : 500);
	await page.screenshot({ path: `${WEB}/${p}.png` });
	res[p] = {
		errs: errs.slice(0, 3),
		shadowRoots: await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.shadowRoot).length),
		dataTheme: await page.evaluate(() => document.documentElement.getAttribute('data-theme')),
	};
	await page.close();
}
await browser.close();
srv.close();
console.log(JSON.stringify(res));
