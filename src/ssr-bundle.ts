/**
 * SSR bundle generator (entry `adopted-style-sheets/ssr-bundle`, build time only).
 *
 * Turns the style sheets that a theme adopts into each shadow root into ONE global style sheet for server-side
 * rendering without shadow DOM ("tag scope"): every component keeps its rules under its own tag via `@scope`.
 *
 * - `:host` → `:scope`, `:host(X)` → `:scope:is(X)`; `::slotted(X)` → `:is(X)[s-sn]` in a scope of its own.
 * - The scope ends at the content of nested hosts (`[s-id] > *`) and at relocated slot content (`[s-sn]`), both
 *   marked by Stencil's SSR. The parent still styles a nested host itself, as it does in its shadow tree.
 * - Identical layer blocks of several components are emitted once with `@scope (:is(tag-a, tag-b))`; the order of
 *   the blocks per tag is kept (topological order per layer, blocks in a cycle stay private per tag).
 * - `@font-face` and `@keyframes` are hoisted; the layer order statement leads the bundle.
 *
 * postcss and lightningcss are optional peer dependencies: the runtime library does not grow.
 */
import { transform, type Targets } from 'lightningcss';
import postcss, { type ChildNode, type Rule } from 'postcss';

/** Layer order of KoliBri (5.x). */
export const KOLIBRI_LAYER_ORDER = [
	'kol-a11y',
	'kol-global',
	'kol-component',
	'kol-theme-global',
	'kol-theme-component',
	'kol-forced-colors',
	'kol-theme-forced-colors',
] as const;

export type SsrSheet = {
	/** Tag name as rendered (e.g. `fink-button` for a KoliBri component behind `transformTagName`). */
	tag: string;
	/** The style sheets of the shadow root in adoption order (component style, PROPERTIES, GLOBAL, tag style). */
	css: string[];
};

export type SsrBundleOptions = {
	sheets: SsrSheet[];
	/** Layer order; default {@link KOLIBRI_LAYER_ORDER}. Rules outside these layers keep their position at the end. */
	layerOrder?: readonly string[];
	/** File name for the source map; default `theme-ssr.css`. */
	filename?: string;
	/** Browser targets for lightningcss (`browserslistToTargets`). */
	targets?: Targets;
	/** Rewrites every `url(…)` (e.g. icon fonts relative to the bundle). */
	rewriteUrl?: (url: string) => string;
	/** Scope limit for ordinary rules; default `[s-id] > *,[s-sn]`. */
	limit?: string;
	/** Scope limit for `::slotted` rules; default `[s-id] > *`. */
	slotLimit?: string;
};

export type SsrBundleStats = {
	/** Distinct layer blocks. */
	blocks: number;
	/** Blocks emitted per tag because of an order cycle. */
	privatized: number;
	/** `@scope` rules in the bundle. */
	scopeRules: number;
	/** Selectors with `:host` or `::slotted` that could not be translated (should be 0). */
	untranslated: number;
};

export type SsrBundle = {
	/** Minified CSS, starting with the layer order statement. */
	code: string;
	/** Source map (JSON) of `code`. */
	map: string;
	stats: SsrBundleStats;
};

type Block = { layer: string; body: string; tags: string[] };

const UNLAYERED = '';
const PAREN = '((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*)';
const REGEX_SLOTTED = new RegExp(`::slotted\\(${PAREN}\\)`, 'g');
const REGEX_HOST_FN = new RegExp(`:host\\(${PAREN}\\)`, 'g');
const REGEX_HOST = /:host(?![-\w(])/g;
const REGEX_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;

/** Translates one selector of a shadow root into a selector inside `@scope (<host>)`. */
export function toScopeSelector(selector: string): { selector: string; slotted: boolean } {
	let slotted = false;
	const result = selector
		.trim()
		.replace(REGEX_SLOTTED, (_match, inner: string) => {
			slotted = true;
			return `:is(${inner})[s-sn]`;
		})
		.replace(REGEX_HOST_FN, ':scope:is($1)')
		.replace(REGEX_HOST, ':scope');
	return { selector: result, slotted };
}

const isKeyframes = (node: ChildNode): boolean => node.type === 'atrule' && /^(-webkit-)?keyframes$/.test(node.name);

/**
 * Builds the SSR bundle. Pure function: strings in, strings out (no file system).
 */
export function createSsrBundle(options: SsrBundleOptions): SsrBundle {
	const layerOrder = options.layerOrder ?? KOLIBRI_LAYER_ORDER;
	const limit = options.limit ?? '[s-id] > *,[s-sn]';
	const slotLimit = options.slotLimit ?? '[s-id] > *';
	const orderStatement = `@layer ${layerOrder.join(', ')};`;

	const blocks = new Map<string, Block>();
	const sequence = new Map<string, string[]>();
	const hoisted = new Set<string>();

	const addBlock = (tag: string, layer: string, body: string): void => {
		const key = `${layer}|${body}`;
		let block = blocks.get(key);
		if (!block) {
			block = { layer, body, tags: [] };
			blocks.set(key, block);
		}
		block.tags.push(tag);
		const keys = sequence.get(tag) ?? [];
		keys.push(key);
		sequence.set(tag, keys);
	};

	const addSheet = (tag: string, css: string): void => {
		const root = postcss.parse(css.replace(/\uFEFF/g, ''));
		root.walkComments((comment) => {
			comment.remove();
		});
		root.walkAtRules('charset', (rule) => {
			rule.remove();
		});
		if (options.rewriteUrl) {
			const rewrite = options.rewriteUrl;
			root.walkDecls((decl) => {
				if (decl.value.includes('url(')) {
					decl.value = decl.value.replace(REGEX_URL, (_match, quote: string, url: string) => `url(${quote}${rewrite(url)}${quote})`);
				}
			});
		}
		root.walkAtRules((rule) => {
			if (rule.name === 'font-face' || isKeyframes(rule)) {
				hoisted.add(rule.toString());
				rule.remove();
			}
		});
		const loose: string[] = [];
		for (const node of root.nodes) {
			if (node.type === 'atrule' && node.name === 'layer') {
				// Order statements (`@layer a, b;`) carry no rules; the bundle leads with its own.
				if (node.nodes) addBlock(tag, node.params, node.nodes.map(String).join(''));
			} else {
				loose.push(node.toString());
			}
		}
		if (loose.length > 0) addBlock(tag, UNLAYERED, loose.join(''));
	};

	for (const sheet of options.sheets) {
		for (const css of sheet.css) addSheet(sheet.tag, css);
	}

	let untranslated = 0;
	const scoped = (body: string, tags: string[]): string => {
		const inner = postcss.root();
		const slot = postcss.root();
		// A copy: append() moves the node out of the parsed root.
		for (const node of [...postcss.parse(body).nodes]) {
			let hasSlot = false;
			const fix = (rule: Rule): void => {
				const parts = rule.selectors.map(toScopeSelector);
				if (parts.some((part) => part.slotted)) hasSlot = true;
				rule.selector = parts.map((part) => part.selector).join(',');
				if (/:host|::slotted/.test(rule.selector)) untranslated++;
			};
			if (node.type === 'rule') fix(node);
			if ('walkRules' in node) node.walkRules(fix);
			(hasSlot ? slot : inner).append(node);
		}
		const host = tags.length === 1 ? tags[0] : `:is(${tags.join(',')})`;
		let out = '';
		if (inner.nodes.length > 0) out += `@scope (${host}) to (${limit}){${inner.toString()}}`;
		if (slot.nodes.length > 0) out += `@scope (${host}) to (${slotLimit}){${slot.toString()}}`;
		return out;
	};

	let privatized = 0;
	const usedLayers = new Set([...blocks.values()].map((block) => block.layer));
	const layers = [...layerOrder, ...[...usedLayers].filter((layer) => layer !== UNLAYERED && !layerOrder.includes(layer)), UNLAYERED];
	let css = `${orderStatement}\n${[...hoisted].join('\n')}\n`;
	for (const layer of layers) {
		const keys = [...blocks.keys()].filter((key) => blocks.get(key)?.layer === layer);
		if (keys.length === 0) continue;
		const indegree = new Map(keys.map((key) => [key, 0]));
		const edges = new Map(keys.map((key) => [key, new Set<string>()]));
		for (const tagKeys of sequence.values()) {
			const list = tagKeys.filter((key) => indegree.has(key));
			for (let i = 1; i < list.length; i++) {
				const from = edges.get(list[i - 1]) as Set<string>;
				if (list[i] !== list[i - 1] && !from.has(list[i])) {
					from.add(list[i]);
					indegree.set(list[i], (indegree.get(list[i]) ?? 0) + 1);
				}
			}
		}
		const queue = keys.filter((key) => indegree.get(key) === 0);
		const done = new Set<string>();
		let body = '';
		while (queue.length > 0) {
			const key = queue.shift() as string;
			done.add(key);
			const block = blocks.get(key) as Block;
			body += scoped(block.body, [...new Set(block.tags)]);
			for (const next of edges.get(key) ?? []) {
				indegree.set(next, (indegree.get(next) ?? 0) - 1);
				if (indegree.get(next) === 0) queue.push(next);
			}
		}
		// Cycles: the rest per tag, privately and in the tag's own order.
		for (const [tag, tagKeys] of sequence) {
			for (const key of tagKeys) {
				const block = blocks.get(key) as Block;
				if (block.layer === layer && !done.has(key)) {
					body += scoped(block.body, [tag]);
					privatized++;
				}
			}
		}
		css += layer === UNLAYERED ? `${body}\n` : `@layer ${layer}{${body}}\n`;
	}

	const filename = options.filename ?? 'theme-ssr.css';
	const result = transform({
		filename,
		code: new TextEncoder().encode(css),
		minify: true,
		sourceMap: true,
		targets: options.targets,
	});
	let code = new TextDecoder().decode(result.code);
	const map = JSON.parse(new TextDecoder().decode(result.map ?? new Uint8Array())) as { mappings: string };
	// lightningcss drops the leading order statement when minifying; put it back (and shift the map by one line).
	if (!code.startsWith(`@layer ${layerOrder[0]},`)) {
		code = `${orderStatement}\n${code}`;
		map.mappings = `;${map.mappings}`;
	}
	return {
		code,
		map: JSON.stringify(map),
		stats: {
			blocks: blocks.size,
			privatized,
			scopeRules: (code.match(/@scope/g) ?? []).length,
			untranslated,
		},
	};
}
