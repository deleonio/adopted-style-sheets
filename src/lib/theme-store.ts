import log from 'loglevel';

import type { Theming } from '../theming';
import { STORE } from './window';

const minifyCss = (css: string) =>
	css
		.replace(/\/\*[\s\S]*?\*\//g, '') // Entferne Kommentare
		.replace(/\s*([{},;])\s*/g, '$1') // Entferne Leerzeichen rund um Tokens (ohne ':')
		.replace(/:\s+/g, ':') // Entferne Leerzeichen nach ':'
		.replace(/\s+/g, ' ') // Reduziere Mehrfach-Whitespace auf ein Leerzeichen
		.replace(/;\}/g, '}') // Entferne unnötiges Semikolon vor geschweifter Klammer
		.trim();

/*
 * Abwärtskompatibilität: KoliBri teilt den Speicher `A11yUi` zwischen allen gebündelten Kopien dieser Bibliothek
 * (`globalThis.KoliBriGlobals.themes`). Stammt das geteilte Objekt von einer älteren Version, fehlen
 * `THEME_SHEETS` und `THEME_LOADERS`; sie werden dann hier angelegt. `THEMES` hält immer das verkettete CSS als
 * String, damit ältere Kopien es unverändert lesen.
 */
const themeSheets = (): Map<string, Map<string, string[]>> => (STORE.A11yUi.THEME_SHEETS ??= new Map<string, Map<string, string[]>>());
const themeLoaders = (): Map<string, Map<string, Theming.LazyStyle>> => (STORE.A11yUi.THEME_LOADERS ??= new Map<string, Map<string, Theming.LazyStyle>>());

const getThemeMap = <T>(store: Map<string, Map<string, T>>, themeName: string): Map<string, T> => {
	let map = store.get(themeName);
	if (!map) {
		map = new Map();
		store.set(themeName, map);
	}
	return map;
};

/**
 * Legt das CSS eines Theme-Schlüssels ab. `THEMES` hält immer das verkettete CSS (für `getCssStyle`);
 * `THEME_SHEETS` zusätzlich die einzelnen Fragmente, wenn der Schlüssel als Liste registriert wurde.
 */
export const storeThemeStyle = (themeName: string, tagName: string, style: Theming.StyleValue, append = false): void => {
	const themeMap = getThemeMap(STORE.A11yUi.THEMES, themeName);
	const sheetMap = getThemeMap(themeSheets(), themeName);
	themeLoaders().get(themeName)?.delete(tagName);

	if (Array.isArray(style) || (append && sheetMap.has(tagName))) {
		const previous = append ? (sheetMap.get(tagName) ?? (themeMap.has(tagName) ? [themeMap.get(tagName) as string] : [])) : [];
		const sheets = [...previous, ...(Array.isArray(style) ? style : [style]).map(minifyCss)].filter((sheet) => sheet.length > 0);
		sheetMap.set(tagName, sheets);
		themeMap.set(tagName, sheets.join(''));
	} else {
		sheetMap.delete(tagName);
		if (append && themeMap.has(tagName)) {
			themeMap.set(tagName, minifyCss(`${themeMap.get(tagName) as string}${style}`));
		} else {
			themeMap.set(tagName, minifyCss(style));
		}
	}
};

export const storeThemeLoader = (themeName: string, tagName: string, loader: Theming.LazyStyle): void => {
	getThemeMap(themeLoaders(), themeName).set(tagName, loader);
};

const PENDING: Map<string, Promise<void>> = new Map();

const unwrap = (value: Theming.StyleValue | { default: Theming.StyleValue }): Theming.StyleValue =>
	typeof value === 'object' && value !== null && !Array.isArray(value) && 'default' in value ? value.default : value;

/**
 * Löst den Lazy-Loader eines Theme-Schlüssels auf (einmal, auch bei parallelen Aufrufen). Gibt `undefined` zurück,
 * wenn für den Schlüssel kein Loader offen ist – dann ist das CSS bereits synchron verfügbar.
 */
export const resolveThemeStyle = (themeName: string, tagName: string): Promise<void> | undefined => {
	const loader = themeLoaders().get(themeName)?.get(tagName);
	if (!loader) {
		return undefined;
	}
	const key = `${themeName}|${tagName}`;
	let pending = PENDING.get(key);
	if (!pending) {
		pending = Promise.resolve()
			.then(loader)
			.then((value) => {
				// Nur übernehmen, wenn der Loader nicht inzwischen ersetzt wurde.
				if (themeLoaders().get(themeName)?.get(tagName) === loader) {
					storeThemeStyle(themeName, tagName, unwrap(value));
				}
			})
			.catch((error: unknown) => {
				// Ein fehlgeschlagener Loader darf die Komponente nicht dauerhaft verstecken: ohne Theme-CSS weiter.
				themeLoaders().get(themeName)?.delete(tagName);
				log.error(`[Theming] Loading the styles of "${tagName}" for theme "${themeName}" failed.`, error);
			})
			.finally(() => PENDING.delete(key));
		PENDING.set(key, pending);
	}
	return pending;
};

/**
 * Die Stylesheets eines Theme-Schlüssels in Adoptionsreihenfolge; `['']`, wenn keins registriert ist. Die Fragmente
 * gelten nur, solange sie zum verketteten CSS in `THEMES` passen: Hat eine ältere Kopie der Bibliothek den Schlüssel
 * seitdem direkt in `THEMES` geändert, gilt deren CSS.
 */
export const getThemeSheets = (themeName: string, tagName: string): string[] => {
	const joined = STORE.A11yUi.THEMES.get(themeName)?.get(tagName);
	const sheets = themeSheets().get(themeName)?.get(tagName);
	if (sheets && sheets.length > 0 && sheets.join('') === joined) {
		return sheets;
	}
	return [joined ?? ''];
};
