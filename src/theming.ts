import type { Common } from './common';
import type { FeatureFlags } from './theme';

export declare namespace Theming {
	export type PatchOptions = {
		append?: boolean;
	};
	export type Props<Prefix extends string, Key extends string> = Uppercase<Common.PrefixedKey<Prefix, Key> | 'GLOBAL' | 'PROPERTIES'>;
	/**
	 * CSS eines Theme-Schlüssels:
	 * - `string`:   ein Stylesheet (bisheriges Verhalten).
	 * - `string[]`: mehrere Stylesheets (Fragmente). Gleiche Fragmente verschiedener Komponenten werden als ein
	 *               gemeinsames `CSSStyleSheet` adoptiert (Dedup über Komponenten hinweg).
	 * - Funktion:   Lazy-Loader; wird erst aufgerufen, wenn die erste Komponente dieses Tags gestylt wird
	 *               (oder per `preloadThemeStyles`). Liefert `string`, `string[]` oder ein Modul mit `default`.
	 */
	export type StyleValue = string | string[];
	export type LazyStyle = () => Promise<StyleValue | { default: StyleValue }>;
	export type Style = StyleValue | LazyStyle;
	export type Map<Prefix extends string, Key extends string> = {
		[K in Props<Prefix, Key>]?: Style;
	};
	export type Patch<Name extends string, Prefix extends string, Key extends string> = (
		name: Name,
		map: Map<Prefix, Key>,
		options?: PatchOptions,
		features?: FeatureFlags,
	) => Name;
	export type RegisterPatch<Name extends string, Prefix extends string, Key extends string> = (patch: Patch<Name, Prefix, Key>) => Name;
	export type Register<Name extends string, Prefix extends string, Key extends string> = (
		name: Name,
		map: Map<Prefix, Key>,
		features?: FeatureFlags,
	) => RegisterPatch<Name, Prefix, Key>;
}

/**
 * Creates a theme patch for `register()`.
 *
 * @param name     Unique theme identifier.
 * @param map      CSS map per component tag (plus `GLOBAL`/`PROPERTIES`).
 * @param features Feature-flag defaults pinned to this theme (stored per theme name in the engine
 *                 at `register()` time). Components resolve them for their active theme via
 *                 `getFeatureFlag(key, element)` / `getThemeFeatures(name)`; the app does not read
 *                 them. A global `register(..., { features })` override still wins per key (theme
 *                 flags are defaults, app options are overrides).
 */
export const createTheme: Theming.Register<string, string, string> = <Name extends string, Prefix extends string, Key extends string>(
	name: Name,
	map: Theming.Map<Prefix, Key>,
	features?: FeatureFlags,
): Theming.RegisterPatch<Name, Prefix, Key> => {
	return (patch): Name =>
		patch(
			name,
			map,
			{
				append: false,
			},
			features,
		);
};
