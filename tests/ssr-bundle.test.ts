import { strict as assert } from 'node:assert';
import { createSsrBundle, toScopeSelector } from '../src/ssr-bundle';

describe('ssr-bundle', () => {
	it('translates :host and ::slotted into @scope selectors', () => {
		assert.deepEqual(toScopeSelector(':host'), { selector: ':scope', slotted: false });
		assert.deepEqual(toScopeSelector(':host(:not([hidden])) .x'), { selector: ':scope:is(:not([hidden])) .x', slotted: false });
		assert.deepEqual(toScopeSelector('::slotted(p)'), { selector: ':is(p)[s-sn]', slotted: true });
	});

	it('shares identical layer blocks, hoists @font-face, rewrites URLs and leads with the layer order', () => {
		const shared = '@layer kol-a11y, kol-global, kol-component;@layer kol-global { :host { color: red; } }';
		const { code, stats } = createSsrBundle({
			sheets: [
				{ tag: 'fink-a', css: [shared, '@layer kol-component { .a { margin: 0; } ::slotted(p) { margin: 1px; } }'] },
				{ tag: 'fink-b', css: [shared, '@font-face { font-family: x; src: url("x.woff2"); }'] },
			],
			rewriteUrl: (url) => `./assets/${url}`,
		});
		assert.ok(code.startsWith('@layer kol-a11y, kol-global, kol-component, kol-theme-global,'), code);
		assert.match(code, /@font-face\{[^}]*url\("?\.\/assets\/x\.woff2"?\)/);
		assert.match(code, /@layer kol-global\{@scope ?\(:is\(fink-a,fink-b\)\) to \(\[s-id\]>\*,\s?\[s-sn\]\)\{:scope\{color:red\}\}\}/);
		assert.match(code, /@scope ?\(fink-a\) to \(\[s-id\]>\*\)\{:is\(p\)\[s-sn\]\{margin:1px\}\}/);
		assert.equal(stats.untranslated, 0);
		assert.equal(stats.privatized, 0);
	});

	it('keeps the block order of each tag in a cycle and shares the rest', () => {
		const x = '@layer kol-component { .x { color: red; } }';
		const y = '@layer kol-component { .y { color: blue; } }';
		const z = '@layer kol-component { .z { color: green; } }';
		const { code, stats } = createSsrBundle({
			sheets: [
				{ tag: 'fink-a', css: [x, y, z] },
				{ tag: 'fink-b', css: [y, x, z] },
			],
		});
		const order = (tag: string): string[] =>
			[...code.matchAll(/@scope ?\(([^)]*\)?)\) to \([^)]*\)\{\.(\w)\{/g)].filter((m) => m[1].includes(tag)).map((m) => m[2]);
		assert.deepEqual(order('fink-a'), ['x', 'y', 'z']);
		assert.deepEqual(order('fink-b'), ['y', 'x', 'z']);
		assert.match(code, /@scope ?\(:is\(fink-a,fink-b\)\) to \([^)]*\)\{\.z\{/);
		assert.equal(stats.privatized, 1);
	});
});
