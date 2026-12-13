import assert from 'node:assert/strict';

import { adoptStore, STORE } from '../src/lib/window';

describe('Test: one theme store for all copies of the library', () => {
	it('shares its store on globalThis, so a second copy sees the themes the first one registered', () => {
		assert.equal((globalThis as { A11yUi?: unknown }).A11yUi, STORE.A11yUi);
		const scope: { A11yUi?: unknown } = {};
		const first = adoptStore(scope);
		first.THEMES.set('shared', new Map([['GLOBAL', ':host{display:block}']]));
		const second = adoptStore(scope);
		assert.equal(second, first);
		assert.equal(second.THEMES.get('shared')?.get('GLOBAL'), ':host{display:block}');
	});

	it('adopts a store of an older version and adds the fields it lacks', () => {
		const themes = new Map([['old', new Map([['GLOBAL', 'a{color:red}']])]]);
		const scope: { A11yUi?: unknown } = { A11yUi: { THEMES: themes, CSS_STYLE_CACHE: new Map(), STYLING_TASK_QUEUE: new Map() } };
		const store = adoptStore(scope);
		assert.equal(store.THEMES, themes);
		assert.ok(store.THEME_SHEETS instanceof Map && store.THEME_LOADERS instanceof Map && store.PERFORMANCE_MEASURES instanceof Map);
		assert.deepEqual(store.THEME_FEATURES, {});
	});
});
