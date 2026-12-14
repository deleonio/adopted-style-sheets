/**
 * SSR bundle generator (entry `adopted-style-sheets/ssr-bundle`, build time only).
 *
 * Turns the style sheets that a theme adopts into each shadow root into ONE global style sheet for server-side
 * rendering without shadow DOM ("tag scope"): every component keeps its rules under its own tag via `@scope`.
 *
 * - `:host` → `:scope`, `:host(X)` → `:scope:is(X)`; `::slotted(X)` → `:is(X)[s-sn]` in a scope of its own.
 * - The scope ends at the content of nested hosts (`[s-id] > *`) and at relocated slot content (`[s-sn]`), both
 *   marked by Stencil's SSR. The parent still styles a nested host itself, as it does in its shadow tree.
 * - With `owner`, content that a component projects into a nested host (Stencil marks it `[s-sn]` with the class of its
 *   owner, e.g. `sc-fink-panel`) stays in the component's scope: the slot container becomes a scope root as well.
 * - Identical rules (same layer, same text) of several components are emitted once with `@scope (:is(tag-a, tag-b))`,
 *   also when their sheets differ otherwise; the order of the rules per tag is kept (lists merged per layer; an order
 *   cycle costs one extra copy of the smallest waiting rule). Rules in a row for the same tags share one `@scope`.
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
	/**
	 * Class that Stencil's scoped rendering puts on every element a tag renders (e.g. `sc-fink-panel`), or undefined.
	 * Blocks of such tags also style content the tag projects into nested hosts; `limit` then does not apply to them.
	 */
	owner?: (tag: string) => string | undefined;
	/**
	 * Class of the elements that hold a tag's slots in Stencil's scoped rendering (e.g. `sc-fink-panel-s`). When every tag
	 * of a block has one, `::slotted(X)` matches only content slotted into that host, not slot content of nested hosts.
	 */
	slotHolder?: (tag: string) => string | undefined;
};

export type SsrBundleStats = {
	/** Distinct rules (top-level nodes of a layer, per layer). */
	blocks: number;
	/** Extra copies of rules because of order cycles. */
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

/** Index after the last top-level combinator (descendant, `>`, `+`, `~`) of a selector: start of its subject compound. */
const subjectStart = (selector: string): number => {
	let depth = 0;
	let start = 0;
	for (let i = 0; i < selector.length; i++) {
		const char = selector[i];
		if (char === '(' || char === '[') depth++;
		else if (char === ')' || char === ']') depth--;
		else if (depth === 0 && /[\s>+~]/.test(char)) start = i + 1;
	}
	return start;
};

/**
 * Host rules in a flat bundle. In the shadow DOM a rule of the outer context on a nested host always beats the host's
 * own `:host` rules; flattened, both meet in one layer and the nearer scope root (the nested host) would win. Host
 * subjects therefore become `:where(:scope)` (one class less for all host rules alike, so their order among themselves
 * stays). `exclude` keeps `:scope` off other roots (slot containers) without adding specificity.
 */
export function hostRule(selector: string, exclude?: string): string {
	const scope = exclude ? `:scope:where(:not(${exclude}))` : ':scope';
	const start = subjectStart(selector);
	const head = selector.slice(0, start).replace(/:scope(?![-\w])/g, scope);
	const subject = selector.slice(start).replace(/:scope(?![-\w])/g, `:where(${scope})`);
	return head + subject;
}

/**
 * Translates one selector of a shadow root into a selector inside `@scope (<host>)`. `slotParent` (selector list of the
 * elements that hold the host's slots, e.g. `:scope,.sc-fink-panel-s`) limits `::slotted` to content slotted into this
 * host; without it, any slot content below the host matches.
 */
export function toScopeSelector(selector: string, slotParent?: string): { selector: string; slotted: boolean } {
	let slotted = false;
	const result = selector
		.trim()
		.replace(REGEX_SLOTTED, (_match, inner: string) => {
			slotted = true;
			return slotParent ? `:is(${inner})[s-sn]:is(:is(${slotParent}) > *)` : `:is(${inner})[s-sn]`;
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
				// Rule by rule: identical rules of several components are shared even when their sheets differ.
				if (node.nodes) for (const child of node.nodes) addBlock(tag, node.params, child.toString());
			} else {
				loose.push(node.toString());
			}
		}
		for (const rule of loose) addBlock(tag, UNLAYERED, rule);
	};

	for (const sheet of options.sheets) {
		for (const css of sheet.css) addSheet(sheet.tag, css);
	}

	let untranslated = 0;
	const scoped = (body: string, tags: string[]): string => {
		const inner = postcss.root();
		const slot = postcss.root();
		const owners = tags.map((tag) => options.owner?.(tag)).filter((owner): owner is string => !!owner);
		const own = owners.length === 1 ? `.${owners[0]}` : `:is(${owners.map((owner) => `.${owner}`).join(',')})`;
		// A slot container is a scope root too; `:host` rules (`:scope`) must only match the host, which never has projected
		// content of its own as a child.
		const projection = `:has(>[s-sn]${own})`;
		const holders = tags.map((tag) => options.slotHolder?.(tag));
		const slotParent = holders.every(Boolean) ? [':scope', ...holders.map((holder) => `.${holder}`)].join(',') : undefined;
		// A copy: append() moves the node out of the parsed root.
		for (const node of [...postcss.parse(body).nodes]) {
			let hasSlot = false;
			const fix = (rule: Rule): void => {
				const parts = rule.selectors.map((selector) => toScopeSelector(selector, slotParent));
				if (parts.some((part) => part.slotted)) hasSlot = true;
				rule.selector = parts.map((part) => (part.slotted ? part.selector : hostRule(part.selector, owners.length > 0 ? projection : undefined))).join(',');
				if (/:host|::slotted/.test(rule.selector)) untranslated++;
			};
			if (node.type === 'rule') fix(node);
			if ('walkRules' in node) node.walkRules(fix);
			(hasSlot ? slot : inner).append(node);
		}
		const host = tags.length === 1 ? tags[0] : `:is(${tags.join(',')})`;
		let out = '';
		if (inner.nodes.length > 0 && owners.length > 0) {
			// Roots: the hosts and every slot container with content the hosts project there. Limits: content of nested hosts
			// and slot content of others; in a slot container also its own elements (not owned by the hosts).
			const roots = `:is(${tags.join(',')},${projection})`;
			out += `@scope (${roots}) to ([s-id] > :not(${own}),[s-sn]:not(${own}),:scope:not(${host}) > :not(${own})){${inner.toString()}}`;
		} else if (inner.nodes.length > 0) out += `@scope (${host}) to (${limit}){${inner.toString()}}`;
		if (slot.nodes.length > 0) out += `@scope (${host}) to (${slotLimit}){${slot.toString()}}`;
		return out;
	};

	let privatized = 0;
	const usedLayers = new Set([...blocks.values()].map((block) => block.layer));
	const layers = [...layerOrder, ...[...usedLayers].filter((layer) => layer !== UNLAYERED && !layerOrder.includes(layer)), UNLAYERED];
	let css = `${orderStatement}\n${[...hoisted].join('\n')}\n`;
	for (const layer of layers) {
		// Per tag: its rules of this layer in order (repeats in a row merged). All lists are merged into one order. A rule
		// is emitted once for every tag whose next rule it is, as soon as no other tag still needs it later. Emitting a
		// rule for a subset of its tags is always correct (each tag keeps its own order), so an order cycle costs only
		// a copy: the smallest waiting rule is emitted for the tags at it now and again later for the others.
		const lists = new Map<string, string[]>();
		for (const [tag, tagKeys] of sequence) {
			const list = tagKeys.filter((key, i) => blocks.get(key)?.layer === layer && key !== tagKeys[i - 1]);
			if (list.length > 0) lists.set(tag, list);
		}
		if (lists.size === 0) continue;
		const position = new Map([...lists.keys()].map((tag) => [tag, 0]));
		// Occurrences not yet emitted: a head is ready when no tag needs it again later.
		const remaining = new Map<string, number>();
		for (const list of lists.values()) for (const key of list) remaining.set(key, (remaining.get(key) ?? 0) + 1);
		const emittedKeys = new Set<string>();
		const groups: { tags: string[]; id: string; bodies: string[] }[] = [];
		while (position.size > 0) {
			const heads = new Map<string, string[]>();
			for (const [tag, index] of position) {
				const head = (lists.get(tag) as string[])[index];
				heads.set(head, [...(heads.get(head) ?? []), tag]);
			}
			const ready = [...heads].filter(([key, tags]) => remaining.get(key) === tags.length);
			const last = groups[groups.length - 1]?.id;
			// Prefer a rule for the same tags as the previous one: it joins that `@scope`.
			const pick = ready.find(([, tags]) => [...tags].sort().join(',') === last) ?? ready[0];
			const key =
				pick?.[0] ??
				[...heads.keys()].reduce((best, next) => ((blocks.get(next) as Block).body.length < (blocks.get(best) as Block).body.length ? next : best));
			if (emittedKeys.has(key)) privatized++;
			emittedKeys.add(key);
			const tags = heads.get(key) as string[];
			const id = [...tags].sort().join(',');
			const rule = (blocks.get(key) as Block).body;
			if (id === last) groups[groups.length - 1].bodies.push(rule);
			else groups.push({ tags, id, bodies: [rule] });
			remaining.set(key, (remaining.get(key) as number) - tags.length);
			for (const tag of tags) {
				const next = (position.get(tag) as number) + 1;
				if (next >= (lists.get(tag) as string[]).length) position.delete(tag);
				else position.set(tag, next);
			}
		}
		const body = groups.map((group) => scoped(group.bodies.join(''), group.tags)).join('');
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
