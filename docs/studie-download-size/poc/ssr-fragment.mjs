// E2-Messung: renderToString im Fragment-Modus (fullDocument: false) mit serializeShadowRoot 'scoped' liefert
// kein <html>/<head>, 0 <style>-Tags und keinen Shadow Root; Stencil schreibt Komponenten-Styles nur in den <head>.
// Geprüft für KoliBri-Tags und, über setTagTransformer, für fink-* (wie in Finks SSR).
// Aufruf (in poc/): node ssr-fragment.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const h = require('./.packages/public-ui-hydrate/package/dist/index.js');
const check = async (label, source, options) => {
	const { html, diagnostics } = await h.renderToString(source, { fullDocument: false, prettyHtml: false, ...options });
	console.log(
		JSON.stringify({
			label,
			bytes: html.length,
			styleTags: (html.match(/<style/g) || []).length,
			head: /<head/.test(html),
			shadowrootmode: /shadowrootmode/.test(html),
			errors: diagnostics.filter((d) => d.level === 'error').length,
		}),
	);
};
await check('kol scoped', '<kol-button _label="A"></kol-button><kol-badge _label="B"></kol-badge><kol-button _label="C"></kol-button>', {
	serializeShadowRoot: 'scoped',
});
await check('kol declarative-shadow-dom', '<kol-button _label="A"></kol-button><kol-badge _label="B"></kol-badge>', {
	serializeShadowRoot: 'declarative-shadow-dom',
});
h.setTagTransformer((t) => t.replace(/^kol-/, 'fink-'));
await check('fink scoped', `<fink-button _label="A"></fink-button><fink-tabs _label="T" _tabs='[{"_label":"x"}]'><p slot="tab-0">X</p></fink-tabs>`, {
	serializeShadowRoot: 'scoped',
});
