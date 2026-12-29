import assert from 'node:assert/strict';

import log from 'loglevel';

import type { ThemeDetails } from '../src';
import type * as RegisterModule from '../src/lib/register';
import { register } from '../src/lib/register';
import { setThemeStyle } from '../src/lib/style-sheet';
import { STORE } from '../src/lib/window';
import { createTheme } from '../src/theming';

const THEME_DEFAULT = createTheme('default', {});
const THEME_LATE = createTheme('spaet', { GLOBAL: ':host{color:red}' });

const captureWarnings = (): { list: string[]; restore: () => void } => {
	const list: string[] = [];
	const original = log.warn.bind(log);
	log.warn = (...args: unknown[]) => {
		list.push(args.map((arg) => String(arg)).join(' '));
	};
	return {
		list,
		restore: () => {
			log.warn = original;
		},
	};
};

const themeDetails = (name: string): ThemeDetails => ({
	cache: true,
	encroachCss: { mode: 'before' },
	loglevel: 'silent',
	mode: 'csr',
	name,
});

const countWarnings = (warnings: string[], part: string): number => warnings.filter((message) => message.includes(part)).length;

describe('Test: false-positive theme warnings', () => {
	let warnings: { list: string[]; restore: () => void };

	beforeEach(() => {
		STORE.A11yUi.Theme = undefined;
		warnings = captureWarnings();
	});

	afterEach(() => {
		warnings.restore();
	});

	describe('presetting of theme options', () => {
		it('detect: auto without a preset theme name does not warn', async () => {
			await register(THEME_DEFAULT, [], { theme: { detect: 'auto' } });
			assert.equal(countWarnings(warnings.list, 'presetting of theme options'), 0);
		});

		it('detect: auto with any ignored preset option warns once', async () => {
			await register(THEME_DEFAULT, [], { theme: { detect: 'auto', mode: 'ssr' } });
			assert.equal(countWarnings(warnings.list, 'presetting of theme options'), 1);
			await register(THEME_DEFAULT, [], { theme: { detect: 'auto', name: 'default' } });
			assert.equal(countWarnings(warnings.list, 'presetting of theme options'), 1);
		});
	});

	describe('locked theme process', () => {
		it('a later register() patching a theme does not warn', async () => {
			await register(THEME_DEFAULT, [], { theme: { detect: 'fixed', name: 'default' } });
			assert.equal(warnings.list.length, 0, 'the first register() is warning-free here');
			await register([THEME_LATE], [], { theme: { detect: 'fixed', name: 'default' } });
			assert.equal(countWarnings(warnings.list, 'theme process is locked'), 0);
		});

		it('a failing register() locks the theme process again', () => {
			// The lock warns once per module instance, so this case needs one of its own.
			const path = require.resolve('../src/lib/register');
			delete require.cache[path];
			// eslint-disable-next-line @typescript-eslint/no-require-imports
			const fresh = require(path) as typeof RegisterModule;
			const invalid = createTheme('X!', {});
			assert.throws(() => fresh.register(invalid, []), /is not valid/);
			fresh.setThemeTag('default', 'KOL-X', ':host{}');
			assert.equal(countWarnings(warnings.list, 'theme process is locked'), 1);
		});
	});

	describe('not registered theme', () => {
		it('an element removed before the styling runs does not warn', function (done) {
			this.timeout(1000);
			const elm = document.createElement('my-component');
			document.body.appendChild(elm);
			setThemeStyle(elm, themeDetails('fehlt-x'));
			elm.remove();
			elm.classList.add('hydrated');
			setTimeout(() => {
				assert.equal(countWarnings(warnings.list, 'is not registered'), 0);
				done();
			}, 100);
		});

		it('a removed element does not swallow the warning for a connected one of the same tag', function (done) {
			this.timeout(1000);
			const removed = document.createElement('my-component');
			const connected = document.createElement('my-component');
			document.body.appendChild(removed);
			setThemeStyle(removed, themeDetails('fehlt-z'));
			removed.remove();
			removed.classList.add('hydrated');
			setTimeout(() => {
				document.body.appendChild(connected);
				setThemeStyle(connected, themeDetails('fehlt-z'));
				connected.classList.add('hydrated');
				setTimeout(() => {
					assert.equal(countWarnings(warnings.list, 'is not registered'), 1);
					connected.remove();
					done();
				}, 100);
			}, 100);
		});

		it('a registered theme without styles does not warn and is cached', function (done) {
			this.timeout(1000);
			void register(createTheme('leer', {}), []);
			const elm = document.createElement('my-component');
			document.body.appendChild(elm);
			setThemeStyle(elm, themeDetails('leer'));
			elm.classList.add('hydrated');
			setTimeout(() => {
				assert.equal(countWarnings(warnings.list, 'is not registered'), 0);
				assert.ok(STORE.A11yUi.CSS_STYLE_CACHE.get('leer')?.has('MY-COMPONENT'), 'styles are cached');
				elm.remove();
				done();
			}, 100);
		});

		it('a connected element with an unregistered theme warns', function (done) {
			this.timeout(1000);
			const elm = document.createElement('my-component');
			document.body.appendChild(elm);
			setThemeStyle(elm, themeDetails('fehlt-y'));
			elm.classList.add('hydrated');
			setTimeout(() => {
				assert.equal(countWarnings(warnings.list, 'is not registered'), 1);
				elm.remove();
				done();
			}, 100);
		});
	});
});
