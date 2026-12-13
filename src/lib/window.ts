import type { FeatureFlags, RegisterThemeOptions, ThemeDetails } from '../theme';
import type { Theming } from '../theming';
import { isTestEnvironment } from './helpers';

export type StylingTask = {
	resetCss: () => void;
	themeDetails: ThemeDetails;
};

export type Measure = {
	count: number;
	totalTime: number;
};

type Store = {
	A11yUi: {
		CSS_STYLE_CACHE: Map<string, Map<string, string[]>>;
		FEATURES: FeatureFlags;
		IS_TEST_ENVIRONMENT: boolean;
		PERFORMANCE_MEASURES: Map<string, Measure>;
		STYLING_TASK_QUEUE: Map<HTMLElement, StylingTask>;
		Theme?: RegisterThemeOptions;
		THEMES: Map<string, Map<string, string>>;
		/**
		 * Fragment-Listen je Theme und Tag (nur für Schlüssel, die als `string[]` registriert wurden). Optional, weil ein
		 * von einer älteren Version angelegter, geteilter Speicher sie nicht hat (siehe `theme-store.ts`).
		 */
		THEME_SHEETS?: Map<string, Map<string, string[]>>;
		/** Noch nicht aufgelöste Lazy-Loader je Theme und Tag (optional wie `THEME_SHEETS`). */
		THEME_LOADERS?: Map<string, Map<string, Theming.LazyStyle>>;
		THEME_FEATURES: Record<string, FeatureFlags>;
		showAverageTimes: () => Record<string, number[]>;
	};
};

type A11yUi = Store['A11yUi'];

const createA11yUi = (): A11yUi => {
	const store: A11yUi = {
		CSS_STYLE_CACHE: new Map(),
		FEATURES: {},
		IS_TEST_ENVIRONMENT: isTestEnvironment(),
		PERFORMANCE_MEASURES: new Map(),
		STYLING_TASK_QUEUE: new Map(),
		THEMES: new Map(),
		THEME_SHEETS: new Map(),
		THEME_LOADERS: new Map(),
		THEME_FEATURES: {},
		showAverageTimes: () => {
			const averages: Record<string, number[]> = {};
			for (const [tagName, measure] of store.PERFORMANCE_MEASURES.entries()) {
				averages[tagName] = [measure.totalTime / measure.count, measure.count];
			}
			const sorted = Object.entries(averages).sort((a, b) => b[1][0] - a[1][0]);
			console.table(Object.fromEntries(sorted.map(([tag, [avg, count]]) => [tag, { 'avg (ms)': parseFloat(avg.toFixed(2)), count }])));
			return averages;
		},
	};
	return store;
};

/**
 * Ein Speicher für alle Kopien dieser Bibliothek auf einer Seite. Jedes Bundle (z. B. Lazy- und Custom-Elements-Build
 * von KoliBri, oder eine Bibliothek, die adopted-style-sheets selbst einbettet) bringt seine eigene Kopie mit. Liegt unter
 * `globalThis.A11yUi` schon ein Speicher, übernimmt diese Kopie ihn und ergänzt fehlende Felder (ältere Versionen kennen
 * z. B. `THEME_SHEETS` nicht); sonst legt sie ihn dort an. So sieht jede Kopie die Themes, die eine andere registriert hat.
 */
export const adoptStore = (scope: { A11yUi?: unknown }): A11yUi => {
	const existing = scope.A11yUi as Partial<A11yUi> | undefined;
	if (existing && typeof existing === 'object' && existing.THEMES instanceof Map) {
		const fresh = createA11yUi();
		for (const key of Object.keys(fresh) as (keyof A11yUi)[]) {
			if (existing[key] === undefined) (existing as Record<string, unknown>)[key] = fresh[key];
		}
		return existing as A11yUi;
	}
	const store = createA11yUi();
	try {
		scope.A11yUi = store;
	} catch {
		// Eingefrorener oder nur lesbarer globaler Bereich: dann nur diese Kopie.
	}
	return store;
};

/**
 * We try to store our date in the global window object.
 *
 * - Browser: window
 * - Node: global
 * - WebWorker: self
 * - ServiceWorker: self
 * - Other: object
 */
export const STORE: Store = {
	A11yUi: adoptStore(globalThis as { A11yUi?: unknown }),
};
