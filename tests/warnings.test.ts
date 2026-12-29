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

/** `register` warns once per module instance, so a case that counts these warnings needs its own. */
const freshRegisterModule = (): typeof RegisterModule => {
	const path = require.resolve('../src/lib/register');
	delete require.cache[path];
	// eslint-disable-next-line @typescript-eslint/no-require-imports
	return require(path) as typeof RegisterModule;
};

/** Resolves once the styling task of the element is done, which is after any warning it raises. */
const styled = async (elm: HTMLElement): Promise<void> => {
	while (STORE.A11yUi.STYLING_TASK_QUEUE.has(elm)) {
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
};

const styleElement = (themeName: string, detach = false): { elm: HTMLElement; done: Promise<void> } => {
	const elm = document.createElement('my-component');
	document.body.appendChild(elm);
	setThemeStyle(elm, themeDetails(themeName));
	if (detach) elm.remove();
	elm.classList.add('hydrated');
	return { elm, done: styled(elm) };
};

describe('Test: false-positive theme warnings', () => {
	let warnings: { list: string[]; restore: () => void };

	beforeEach(() => {
		STORE.A11yUi.Theme = undefined;
		warnings = captureWarnings();
	});

	afterEach(() => {
		STORE.A11yUi.Theme = undefined;
		warnings.restore();
	});

	describe('presetting of theme options', () => {
		it('detect: auto without a preset theme option does not warn', async () => {
			await freshRegisterModule().register(THEME_DEFAULT, [], { theme: { detect: 'auto' } });
			assert.equal(countWarnings(warnings.list, 'presetting of theme options'), 0);
		});

		it('detect: auto with any ignored preset option warns once', async () => {
			const fresh = freshRegisterModule();
			await fresh.register(THEME_DEFAULT, [], { theme: { detect: 'auto', mode: 'ssr' } });
			assert.equal(countWarnings(warnings.list, 'presetting of theme options'), 1);
			await fresh.register(THEME_DEFAULT, [], { theme: { detect: 'auto', name: 'default' } });
			assert.equal(countWarnings(warnings.list, 'presetting of theme options'), 1);
		});

		it('detect: fixed passes theme.loglevel on', async () => {
			await register(THEME_DEFAULT, [], { theme: { detect: 'fixed', loglevel: 'debug', name: 'default' } });
			assert.equal((STORE.A11yUi.Theme as ThemeDetails | undefined)?.loglevel, 'debug');
		});
	});

	describe('locked theme process', () => {
		it('a later register() patching a theme does not warn', async () => {
			const fresh = freshRegisterModule();
			await fresh.register(THEME_DEFAULT, [], { theme: { detect: 'fixed', name: 'default' } });
			await fresh.register([THEME_LATE], [], { theme: { detect: 'fixed', name: 'default' } });
			assert.equal(countWarnings(warnings.list, 'theme process is locked'), 0);
		});

		it('a failing register() locks the theme process again', () => {
			const fresh = freshRegisterModule();
			const invalid = createTheme('X!', {});
			assert.throws(() => fresh.register(invalid, []), /is not valid/);
			fresh.setThemeTag('default', 'KOL-X', ':host{}');
			assert.equal(countWarnings(warnings.list, 'theme process is locked'), 1);
		});
	});

	describe('not registered theme', () => {
		it('an element removed before the styling runs does not warn', async () => {
			await styleElement('fehlt-x', true).done;
			assert.equal(countWarnings(warnings.list, 'is not registered'), 0);
		});

		it('a removed element does not swallow the warning for a connected one of the same tag', async () => {
			await styleElement('fehlt-z', true).done;
			const { elm, done } = styleElement('fehlt-z');
			await done;
			assert.equal(countWarnings(warnings.list, 'is not registered'), 1);
			elm.remove();
		});

		it('a registered theme without styles does not warn and is cached', async () => {
			await register(createTheme('leer', {}), []);
			const { elm, done } = styleElement('leer');
			await done;
			assert.equal(countWarnings(warnings.list, 'is not registered'), 0);
			assert.ok(STORE.A11yUi.CSS_STYLE_CACHE.get('leer')?.has('MY-COMPONENT'), 'styles are cached');
			elm.remove();
		});

		it('a connected element with an unregistered theme warns', async () => {
			const { elm, done } = styleElement('fehlt-y');
			await done;
			assert.equal(countWarnings(warnings.list, 'is not registered'), 1);
			elm.remove();
		});
	});
});
