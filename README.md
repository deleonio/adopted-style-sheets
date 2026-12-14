# Adopted Style Sheets

[![CI](https://github.com/deleonio/adopted-style-sheets/actions/workflows/ci.yml/badge.svg)](https://github.com/deleonio/adopted-style-sheets/actions/workflows/ci.yml)
[![Publish](https://github.com/deleonio/adopted-style-sheets/actions/workflows/publish.yml/badge.svg)](https://github.com/deleonio/adopted-style-sheets/actions/workflows/publish.yml)
[![npm](https://img.shields.io/npm/v/adopted-style-sheets)](https://www.npmjs.com/package/adopted-style-sheets)
[![npm provenance](https://img.shields.io/badge/npm-provenance-enabled-5faea3)](https://www.npmjs.com/package/adopted-style-sheets)

[![Downloads](https://img.shields.io/npm/dt/adopted-style-sheets)](https://www.npmjs.com/package/adopted-style-sheets)
[![npm license](https://img.shields.io/npm/l/adopted-style-sheets)](https://github.com/deleonio/adopted-style-sheets/blob/main/LICENSE)
[![types](https://img.shields.io/badge/types-TypeScript-blue)](https://www.typescriptlang.org/)
[![minzip](https://img.shields.io/bundlephobia/minzip/adopted-style-sheets)](https://bundlephobia.com/package/adopted-style-sheets)
[![min](https://img.shields.io/bundlephobia/min/adopted-style-sheets)](https://bundlephobia.com/package/adopted-style-sheets)

[![Stars](https://img.shields.io/github/stars/deleonio/adopted-style-sheets)](https://github.com/deleonio/adopted-style-sheets/stargazers)
[![Forks](https://img.shields.io/github/forks/deleonio/adopted-style-sheets)](https://github.com/deleonio/adopted-style-sheets/network/members)
[![Issues](https://img.shields.io/github/issues/deleonio/adopted-style-sheets)](https://github.com/deleonio/adopted-style-sheets/issues)
[![Pull Requests](https://img.shields.io/github/issues-pr/deleonio/adopted-style-sheets)](https://github.com/deleonio/adopted-style-sheets/pulls)

[![Last commit](https://img.shields.io/github/last-commit/deleonio/adopted-style-sheets)](https://github.com/deleonio/adopted-style-sheets/commits)
[![Commit activity](https://img.shields.io/github/commit-activity/m/deleonio/adopted-style-sheets)](https://github.com/deleonio/adopted-style-sheets/graphs/commit-activity)
[![Contributors](https://img.shields.io/github/contributors/deleonio/adopted-style-sheets)](https://github.com/deleonio/adopted-style-sheets/graphs/contributors)
[![Release date](https://img.shields.io/github/release-date/deleonio/adopted-style-sheets)](https://github.com/deleonio/adopted-style-sheets/releases)

Repository: [github.com/deleonio/adopted-style-sheets](https://github.com/deleonio/adopted-style-sheets) · Issues: [github.com/deleonio/adopted-style-sheets/issues](https://github.com/deleonio/adopted-style-sheets/issues)

## Overview

This library implements functions to use the adopted style of web components for multiple themes. It makes it possible to reuse a web component with multiple style guides (themes).

## Features

- **Theme Management**: Easily switch between different themes for your web components.
- **Reusable Components**: Create web components that can adapt to various style guides without modification.
- **Dynamic Styling**: Apply styles dynamically based on user preferences or application state.

## Installation

To install the library, you can use npm or yarn:

```sh
npm install adopted-style-sheets
```

```sh
yarn add adopted-style-sheets
```

## Usage

Register themes with the `Theme` class – components pick up the styles of the active theme automatically:

```ts
import { createTheme, register } from 'adopted-style-sheets';

const THEME = createTheme('my-theme', {
	GLOBAL: 'body { background-color: #fafafa; color: #1a1a1a; }',
	PROPERTIES: { '--color-primary': '#2563eb' },
});

register(THEME, [], {
	theme: { detect: 'auto' },
});
```

Switch themes at runtime via the `data-theme` attribute on any ancestor element.

## API

The library exports the following functions:

| Function                                         | Description                                         |
| ------------------------------------------------ | --------------------------------------------------- |
| `createTheme`                                    | Creates a theme from a CSS map per component tag    |
| `register`                                       | Registers themes, translations, loaders and options |
| `setTheme` / `patchTheme`                        | Sets or patches theme styles                        |
| `setThemeStyle`                                  | Sets a style for a specific theme                   |
| `setThemeTag` / `patchThemeTag`                  | Sets or patches the theme tag                       |
| `getCssStyle`                                    | Returns the current CSS style                       |
| `getTheme` / `getThemeDetails`                   | Returns theme information                           |
| `getDefaultThemeName` / `getDefaultThemeDetails` | Returns the default theme information               |
| `getRegisteredThemes`                            | Returns all registered themes                       |
| `getRegisteredThemeByName`                       | Returns a theme by name                             |
| `getRegisteredThemeNames`                        | Returns all registered theme names                  |
| `getFeatureFlag`                                 | Resolves a feature flag for the active theme        |
| `getThemeFeatures`                               | Returns the feature flags pinned to a theme         |
| `mergeFeatureFlags`                              | Combines multiple feature flag objects              |
| `preloadThemeStyles`                             | Loads lazy theme styles before components need them |

### Fragment lists and lazy styles

A key of the theme map accepts a string (one stylesheet), a list of strings (fragments) or a function (lazy loader).
Both forms are optional and backward compatible: the store keeps the joined CSS of every key as a string, so older
copies of this library that share the store (e.g. bundled in a component library) read it unchanged.

```ts
import { createTheme, preloadThemeStyles, register } from 'adopted-style-sheets';

const SHARED = '.input { border: 1px solid; }';

const THEME = createTheme('my-theme', {
	GLOBAL: ':host { font-family: sans-serif; }',
	// Fragments: identical fragments of different components are adopted as one shared CSSStyleSheet.
	'MY-INPUT': [SHARED, '.own { color: red; }'],
	'MY-SELECT': [SHARED, '.own { color: blue; }'],
	// Lazy loader: called once, when the first component of this tag is styled (string, list or module default).
	'MY-TABLE': () => import('./styles/my-table.css.js'),
});

await register(THEME, []);

// Optional: load lazy styles ahead of time, e.g. before a route renders its components.
await preloadThemeStyles('my-theme', ['my-table']);
```

A component with a pending lazy style stays hidden until the style has loaded. If the loader fails, the component is
shown without its theme styles and the error is logged.

### One store for all copies

Component libraries often bundle their own copy of this library (KoliBri even two: lazy and custom-elements build). Every
copy uses the store under `globalThis.A11yUi`: the first copy creates it, every later copy adopts it and adds the fields
an older version lacks. A theme registered through one copy therefore styles the components of another. Copies older than
1.2.0-rc.4 still create their own store. If a component is styled with a theme that is not registered, the library logs
one warning per theme name instead of rendering silently unstyled.

### SSR bundle (build time)

For server-side rendering without shadow DOM, `adopted-style-sheets/ssr-bundle` turns the style sheets that each shadow
root adopts into one global style sheet; identical rules of several components are emitted once. The entry runs in Node
only and needs the optional peers `postcss` and `lightningcss`; the runtime library does not change.

```ts
import { createSsrBundle } from 'adopted-style-sheets/ssr-bundle';

const { code, map, stats } = createSsrBundle({
	// Per tag: the sheets in adoption order (component style, PROPERTIES, GLOBAL, tag style).
	sheets: [{ tag: 'my-button', css: [componentCss, theme.PROPERTIES, theme.GLOBAL, theme['MY-BUTTON']] }],
	// Stencil's scope class of the tag as it renders in scoped mode (KoliBri: `sc-kol-<name>-default`).
	scopeClass: (tag) => `sc-${tag}`,
	rewriteUrl: (url) => url.replace(/^\.\.\/assets\//, './assets/'),
});
```

The bundle starts with the layer order statement (default: KoliBri's layers).

**Encapsulation `class` (default, every browser):** the classes of Stencil's scoped rendering (`sc-<id>` on everything a
component renders, `-h` on the host, `-s` on slot containers). Every compound of a selector gets the component's class in
`:where()`, so the specificity stays as in the shadow root; the host is excluded (Stencil also puts the class on a host
rendered with `<Host class="…">`). If you know which tags render such a host, `hostScoped: (tag) => …` returning false
for all others drops that exclusion (`:not(.sc-<id>-h)`) for them. `:host` becomes `.sc-<id>-h`, as the subject `:where(.sc-<id>-h)`: as in the shadow
DOM, a rule of the outer context on a nested host wins over the host's own `:host` rules. `::slotted(X)` matches the
children of the slot containers that the component did not render itself. Rules are nested under their classes (CSS
nesting, Baseline widely available), so a list of classes stands once per run of rules. Content inserted with
`innerHTML` carries no scope class and is not styled: render it as elements.

**Encapsulation `scope` (CSS `@scope`, opt-in):** every component keeps its rules under its own tag, `:host` becomes
`:scope` (host rules `:where(:scope)`), `::slotted(X)` becomes `:is(X)[s-sn]`; the scope ends at the content of nested
hosts (`[s-id] > *`) and at relocated slot content (`[s-sn]`). `owner: (tag) => 'sc-' + tag` keeps content that a
component projects into a nested host in its scope; `slotHolder: (tag) => 'sc-' + tag + '-s'` limits `::slotted` to
content slotted into the host itself. Browsers without `@scope` ignore these rules.

### Feature Flags

Applications can opt in/out of optional component behaviors at registration time.

A theme can pin its own default flags directly via `createTheme(name, map, features)`.
They are applied automatically when the theme is registered:

```ts
import { createTheme } from 'adopted-style-sheets';

export const THEME = createTheme('my-theme', THEME_MAP, { myComponentFlag: 'on' });
```

App-level flags passed to `register()` still win on key collisions, so a theme's
flags act as defaults that the app can override:

```ts
import { register, mergeFeatureFlags } from 'adopted-style-sheets';
import { THEME, FEATURE_FLAGS } from 'my-theme';

register(THEME, loaders, {
	// overrides any flag the theme pinned via createTheme
	features: mergeFeatureFlags(FEATURE_FLAGS, { myComponentFlag: 'off' }),
});
```

The application only registers a theme — it does not read flags. At `register()`
time each theme's pinned flags are stored per theme name; components resolve them
for **their** active theme. Components read the value internally with
`getFeatureFlag`, passing their host element so the flag is resolved from the
nearest `data-theme` ancestor (the fixed default theme is used when no element is
given). Resolution order, first defined wins: a global `register(..., { features })`
override → the active theme's pinned flag → `undefined`.

```ts
import { getFeatureFlag } from 'adopted-style-sheets';

// inside a web component — resolves the flag for the element's theme:
const mode = getFeatureFlag('myComponentFlag', this.host); // 'on' | 'off' | undefined
```

In `detect: 'auto'` mode several themes can be active on the same page, so two
elements under different themes can see different values. Read a theme's pinned
defaults directly by name with `getThemeFeatures`:

```ts
import { getThemeFeatures } from 'adopted-style-sheets';

const flags = getThemeFeatures('my-theme'); // { myComponentFlag: 'on' } | undefined
```

Component libraries get fully typed flags by extending the registry via declaration merging:

```ts
declare module 'adopted-style-sheets' {
	interface FeatureFlagRegistry {
		myComponentFlag: 'on' | 'off';
	}
}
```

## Contributing

We welcome contributions! Please read our [CONTRIBUTING.md](https://github.com/deleonio/adopted-style-sheets/blob/main/CONTRIBUTING.md) for guidelines on how to contribute to this project.

Bug reports and feature requests are welcome via the [issue tracker](https://github.com/deleonio/adopted-style-sheets/issues).

## License

This project is licensed under the EUPL-v1.2-License. See the [LICENSE](https://github.com/deleonio/adopted-style-sheets/blob/main/LICENSE) file for details.

## Acknowledgements

Special thanks to all the contributors who have helped improve this project.
