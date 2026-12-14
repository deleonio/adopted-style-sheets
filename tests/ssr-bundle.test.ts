import { strict as assert } from 'node:assert';
import { createSsrBundle, hostRule, toScopeSelector } from '../src/ssr-bundle';

describe('ssr-bundle', () => {
	it('translates :host and ::slotted into @scope selectors', () => {
		assert.deepEqual(toScopeSelector(':host'), { selector: ':scope', slotted: false });
		assert.deepEqual(toScopeSelector(':host(:not([hidden])) .x'), { selector: ':scope:is(:not([hidden])) .x', slotted: false });
		assert.deepEqual(toScopeSelector('::slotted(p)'), { selector: ':is(p)[s-sn]', slotted: true });
	});

	it('shares identical rules, hoists @font-face, rewrites URLs and leads with the layer order', () => {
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
		assert.match(code, /@layer kol-global\{@scope ?\(:is\(fink-a,fink-b\)\) to \(\[s-id\]>\*,\s?\[s-sn\]\)\{:where\(:scope\)\{color:red\}\}\}/);
		assert.match(code, /@scope ?\(fink-a\) to \(\[s-id\]>\*\)\{:is\(p\)\[s-sn\]\{margin:1px\}\}/);
		assert.equal(stats.untranslated, 0);
		assert.equal(stats.privatized, 0);
	});

	it('keeps the rule order of each tag in a cycle and shares the rest', () => {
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

	it('shares identical rules of otherwise different sheets once and keeps rules in a row for the same tags together', () => {
		const { code } = createSsrBundle({
			sheets: [
				{ tag: 'fink-a', css: ['@layer kol-component { .shared { color: red; } .a1 { margin: 0; } .a2 { margin: 1px; } }'] },
				{ tag: 'fink-b', css: ['@layer kol-component { .shared { color: red; } .b { margin: 2px; } }'] },
			],
		});
		assert.equal(code.match(/\.shared\{/g)?.length, 1, code);
		assert.match(code, /@scope ?\(:is\(fink-a,fink-b\)\) to \([^)]*\)\{\.shared\{color:red\}\}/);
		assert.match(code, /@scope ?\(fink-a\) to \([^)]*\)\{\.a1\{margin:0\}\.a2\{margin:1px\}\}/);
		assert.equal(code.match(/@scope/g)?.length, 3, code);
	});

	it('lowers host rules by one class, so the outer context wins as in the shadow DOM', () => {
		assert.equal(hostRule(':scope:is([_x])'), ':where(:scope):is([_x])');
		assert.equal(hostRule(':scope .x'), ':scope .x');
		assert.equal(hostRule(':scope', ':has(>.p)'), ':where(:scope:where(:not(:has(>.p))))');
	});

	it('styles content a tag projects into a nested host (owner)', () => {
		const { code } = createSsrBundle({
			sheets: [{ tag: 'fink-panel', css: ['@layer kol-component { :host { display: block; } .body { display: grid; } }'] }],
			owner: (tag) => `sc-${tag}`,
		});
		assert.match(code, /@scope ?\(:is\(fink-panel, ?:has\(> ?\[s-sn\]\.sc-fink-panel\)\)\) to \(\[s-id\] ?> ?:not\(\.sc-fink-panel\)/);
		assert.match(code, /:where\(:scope:where\(:not\(:has\(> ?\[s-sn\]\.sc-fink-panel\)\)\)\)\{display:block\}/);
	});

	it('limits ::slotted to content slotted into the host itself (slotHolder)', () => {
		const { code } = createSsrBundle({
			sheets: [{ tag: 'fink-card', css: ['@layer kol-component { .content ::slotted(p) { margin: 0; } }'] }],
			slotHolder: (tag) => `${tag}-s`,
		});
		assert.match(code, /\.content :is\(p\)\[s-sn\]:is\(:is\(:scope, ?\.fink-card-s\) ?> ?\*\)\{margin:0\}/);
	});
});
