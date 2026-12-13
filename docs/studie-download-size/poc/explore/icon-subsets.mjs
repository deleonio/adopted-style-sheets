import fs from 'node:fs';
import { splitRules, joinRules, isIconRule } from '../lib/css-rules.mjs';
import { sizes } from '../lib/sizes.mjs';
const map = JSON.parse(fs.readFileSync('data/fink-map.json', 'utf8'));
const rules = splitRules(map.GLOBAL);
const fa = rules.filter((r) => isIconRule(r) && !/codicon/.test(r.selector));
const cod = rules.filter((r) => isIconRule(r) && /codicon/.test(r.selector));
const used = [
	'chevron-right',
	'chevron-left',
	'check',
	'close',
	'warning',
	'error',
	'star-full',
	'star-empty',
	'search',
	'info',
	'chevron-down',
	'arrow-up',
	'trash',
	'thumbsup',
	'thumbsdown',
	'search-stop',
	'question',
	'play',
	'pass-filled',
	'pass',
	'menu',
	'kebab-vertical',
	'inbox',
	'heart',
	'file',
	'debug-pause',
	'debug-disconnect',
	'copy',
	'cloud-upload',
	'circle-large',
	'circle-filled',
	'chevron-up',
	'arrow-right',
	'arrow-down',
	'add',
];
const isGlyph = (r) =>
	/^\.codicon-[a-z0-9-]+:before$/.test(r.selector.trim()) || (/:before/.test(r.selector) && /codicon-/.test(r.selector) && !/modifier/.test(r.selector));
const codBase = cod.filter((r) => !isGlyph(r));
const codUsed = cod.filter((r) => isGlyph(r) && used.some((u) => new RegExp(`\\.codicon-${u}:before`).test(r.selector)));
const show = (n, rs) => {
	const b = sizes(Buffer.from(joinRules(rs)));
	console.log(n, rs.length, b);
};
show('fa', fa);
show('codicon all', cod);
show('codicon base', codBase);
show('codicon glyph rules', cod.filter(isGlyph));
show('codicon subset35', [...codBase, ...codUsed]);
console.log(
	cod
		.filter(isGlyph)
		.slice(0, 3)
		.map((r) => r.css),
);
