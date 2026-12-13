import assert from 'node:assert/strict';

import { createTheme } from '../src/theming';
import { preloadThemeStyles, register } from '../src';
import { setThemeStyle } from '../src/lib/style-sheet';
import { getThemeSheets } from '../src/lib/theme-store';
import { STORE } from '../src/lib/window';

const DETAILS = { cache: true, encroachCss: false, loglevel: 'silent', mode: 'csr', name: 'lazy' } as const;

const waitFor = async (condition: () => boolean, timeout = 1000) => {
	const start = Date.now();
	while (!condition()) {
		if (Date.now() - start > timeout) throw new Error('timeout');
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
};

const mount = (tagName: string) => {
	const elm = document.createElement(tagName);
	elm.attachShadow({ mode: 'open' });
	document.body.appendChild(elm);
	setThemeStyle(elm, DETAILS);
	elm.classList.add('hydrated');
	return elm;
};

describe('Test: lazy and fragmented theme styles', () => {
	beforeEach(() => {
		STORE.A11yUi.THEMES.clear();
		STORE.A11yUi.THEME_SHEETS?.clear();
		STORE.A11yUi.THEME_LOADERS?.clear();
		STORE.A11yUi.CSS_STYLE_CACHE.clear();
		STORE.A11yUi.STYLING_TASK_QUEUE.clear();
		STORE.A11yUi.Theme = undefined;
	});

	it('loads a lazy component style only when a component of that tag is styled, and only once', async () => {
		const calls: string[] = [];
		const loader = (tag: string, css: string) => () => (calls.push(tag), Promise.resolve({ default: css }));
		await register(
			createTheme('lazy', {
				GLOBAL: ':host{display:block}',
				'MY-BUTTON': loader('MY-BUTTON', '.button{color:red}'),
				'MY-TABLE': loader('MY-TABLE', '.table{color:blue}'),
			}),
			[],
		);
		assert.deepEqual(calls, [], 'nothing is loaded at register time');

		const [a, b] = [mount('my-button'), mount('my-button')];
		await waitFor(() => a.dataset.themed === '' && b.dataset.themed === '');
		assert.deepEqual(calls, ['MY-BUTTON'], 'one request for two buttons, none for the table');
		assert.equal(STORE.A11yUi.THEMES.get('lazy')?.get('MY-BUTTON'), '.button{color:red}');
	});

	it('keeps shared fragments as separate sheets in adoption order', async () => {
		const shared = '.input{border:1px solid}';
		await register(createTheme('lazy', { 'MY-INPUT': [shared, '.own{color:red}'], 'MY-SELECT': [shared, '.own{color:blue}'] }), []);
		assert.deepEqual(getThemeSheets('lazy', 'MY-INPUT'), [shared, '.own{color:red}']);
		assert.deepEqual(getThemeSheets('lazy', 'MY-SELECT'), [shared, '.own{color:blue}']);
		assert.equal(STORE.A11yUi.THEMES.get('lazy')?.get('MY-INPUT'), `${shared}.own{color:red}`, 'getCssStyle keeps the joined CSS');
	});

	it('preloads lazy styles without a mounted component', async () => {
		let loaded = 0;
		await register(createTheme('lazy', { 'MY-CARD': () => (loaded++, Promise.resolve('.card{padding:0}')) }), []);
		await preloadThemeStyles('lazy', ['my-card']);
		assert.equal(loaded, 1);
		assert.equal(STORE.A11yUi.THEME_LOADERS?.get('lazy')?.has('MY-CARD'), false);
		assert.deepEqual(getThemeSheets('lazy', 'MY-CARD'), ['.card{padding:0}']);
	});

	it('shows the component without theme styles when the loader fails', async () => {
		await register(createTheme('lazy', { 'MY-ALERT': () => Promise.reject(new Error('offline')) }), [], { theme: { loglevel: 'silent' } });
		const elm = mount('my-alert');
		// Der Styling-Task wird abgeschlossen (in Browsern wird damit die Sichtbarkeit zurückgesetzt; happy-dom setzt
		// `setProperty('visibility', null)` nicht zurück, das prüft der Browser-POC in docs/studie-download-size).
		await waitFor(() => elm.dataset.themed === '');
		assert.equal(STORE.A11yUi.STYLING_TASK_QUEUE.has(elm), false);
	});

	it('works on a shared store created by an older version without fragment and loader maps', async () => {
		// KoliBri ersetzt STORE.A11yUi durch ein geteiltes Objekt (globalThis.KoliBriGlobals.themes); stammt es von einer
		// älteren Kopie der Bibliothek, fehlen THEME_SHEETS und THEME_LOADERS.
		const current = STORE.A11yUi;
		const legacy = { ...current };
		delete legacy.THEME_SHEETS;
		delete legacy.THEME_LOADERS;
		STORE.A11yUi = legacy;
		try {
			await register(createTheme('lazy', { 'MY-INPUT': ['.a{color:red}', '.b{color:blue}'], 'MY-CARD': () => Promise.resolve('.card{padding:0}') }), []);
			const elm = mount('my-card');
			await waitFor(() => elm.dataset.themed === '');
			assert.equal(legacy.THEMES.get('lazy')?.get('MY-INPUT'), '.a{color:red}.b{color:blue}', 'older copies read the joined string');
			assert.equal(legacy.THEMES.get('lazy')?.get('MY-CARD'), '.card{padding:0}');
		} finally {
			STORE.A11yUi = current;
		}
	});

	it('uses the joined CSS when an older copy changed the key directly in THEMES', async () => {
		await register(createTheme('lazy', { 'MY-INPUT': ['.a{color:red}', '.b{color:blue}'] }), []);
		// Eine ältere Kopie hängt per append direkt an den String in THEMES an und kennt THEME_SHEETS nicht.
		STORE.A11yUi.THEMES.get('lazy')?.set('MY-INPUT', '.a{color:red}.b{color:blue}.c{color:green}');
		assert.deepEqual(getThemeSheets('lazy', 'MY-INPUT'), ['.a{color:red}.b{color:blue}.c{color:green}']);
	});
});
