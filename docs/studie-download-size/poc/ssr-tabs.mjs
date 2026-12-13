// E5-Test: benannte Slots in fink-tabs im Light-DOM-SSR. Variante A verschiebt nach dem Rendern das i-te Kind des Hosts
// an die Stelle von <slot name="tabpanel-slot-i"> im Panel i (wie KoliBris refreshTabPanels im Browser), entfernt
// `hidden` und setzt `slot="tabpanel-slot-i"`. Geprüft wird vor und nach der Client-Hydration, jeweils für den
// heutigen Stand (ohne) und Variante A.
// Aufruf: node ssr-tabs.mjs <web-dir> <bundle.css>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [WEB, BUNDLE] = process.argv.slice(2);
const FINK = path.resolve('.packages/fink-ui-components-0.1.16/package/dist/fink');
const kolH = require('./.packages/public-ui-hydrate/package/dist/index.js');
kolH.setTagTransformer((t) => t.replace(/^kol-/, 'fink-'));

const SOURCE = `<fink-tabs _label="Reiter" _tabs='[{"_label":"Erster"},{"_label":"Zweiter"}]'><p slot="tab-0">Inhalt 1</p><p slot="tab-1">Inhalt 2</p></fink-tabs>`;
const { html: fragment } = await kolH.renderToString(SOURCE, { fullDocument: false, serializeShadowRoot: 'scoped' });

// Variante A: Nachbearbeitung, wie sie @fink-ui/hydrate machen würde.
const relocateTabPanels = (html) => {
	const win = kolH.createWindowFromHtml(`<html><body>${html}</body></html>`, 'e5');
	const doc = win.document;
	for (const host of doc.querySelectorAll('fink-tabs')) {
		const items = Array.from(host.children).filter((el) => el.hasAttribute('slot'));
		items.forEach((el, i) => {
			const slot = host.querySelector(`slot[name="tabpanel-slot-${i}"]`);
			if (!slot) return;
			el.removeAttribute('hidden');
			el.setAttribute('slot', `tabpanel-slot-${i}`);
			slot.parentNode.replaceChild(el, slot);
		});
	}
	return doc.body.innerHTML;
};

const tokens = fs.readFileSync(path.join(FINK, 'tokens.css'), 'utf8');
const LAYER_ORDER =
	'<style>@layer kol-a11y, kol-global, kol-component, kol-theme-global, kol-theme-component, kol-forced-colors, kol-theme-forced-colors;</style>';
const page = (body) =>
	`<!doctype html><html lang="de"><head><meta charset="utf-8">${LAYER_ORDER}<style>${tokens}</style><link rel="stylesheet" href="/bundle.css"></head><body><main style="padding:16px;max-width:640px">${body}</main></body></html>`;
fs.writeFileSync(`${WEB}/tabs-ohne.html`, page(fragment));
fs.writeFileSync(`${WEB}/tabs-a.html`, page(relocateTabPanels(fragment)));

const srv = http
	.createServer((q, r) => {
		const u = decodeURI(q.url.split('?')[0]);
		const f = u === '/bundle.css' ? BUNDLE : u.startsWith('/fink/') ? path.join(FINK, u.slice(6)) : path.join(WEB, u);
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

const state = () =>
	document.querySelector('fink-tabs') &&
	(() => {
		const host = document.querySelector('fink-tabs');
		const ps = Array.from(document.querySelectorAll('p')).filter((p) => /^Inhalt/.test(p.textContent.trim()));
		return {
			shadowRoot: host.shadowRoot !== null,
			p: ps.map((p) => ({
				text: p.textContent.trim(),
				visible: p.checkVisibility(),
				parentIsHost: p.parentElement === host,
				slot: p.getAttribute('slot'),
				assigned: p.assignedSlot ? p.assignedSlot.name : null,
			})),
		};
	})();

const browser = await chromium.launch();
const out = {};
for (const name of ['ohne', 'a']) {
	const tab = await browser.newPage({ viewport: { width: 700, height: 400 }, deviceScaleFactor: 1 });
	const errs = [];
	tab.on('pageerror', (e) => errs.push(e.message));
	tab.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
	await tab.goto(`http://localhost:${port}/tabs-${name}.html`, { waitUntil: 'networkidle' });
	const before = await tab.evaluate(state);
	await tab.screenshot({ path: `${WEB}/tabs-${name}-vorher.png` });
	await tab.addScriptTag({ type: 'module', url: '/fink/fink.esm.js' });
	await tab.waitForFunction(() => document.querySelector('fink-tabs')?.shadowRoot, null, { timeout: 10000 }).catch(() => {});
	await tab.waitForTimeout(2500);
	const after = await tab.evaluate(state);
	await tab.screenshot({ path: `${WEB}/tabs-${name}-nachher.png` });
	// Zweiten Reiter wählen (Button im Shadow Root von fink-tabs bzw. dem eingebetteten Button).
	await tab
		.locator('fink-tabs')
		.getByRole('tab', { name: 'Zweiter' })
		.click({ timeout: 3000 })
		.catch((e) => errs.push('click: ' + e.message.split('\n')[0]));
	await tab.waitForTimeout(500);
	const switched = await tab.evaluate(state);
	out[name] = { before, after, switched, errs: errs.slice(0, 5) };
	await tab.close();
}
await browser.close();
srv.close();
console.log(JSON.stringify(out, null, 1));
