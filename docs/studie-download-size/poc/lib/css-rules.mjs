/**
 * Zerlegt ein Theme-Map-CSS in Top-Level-Regeln (innerhalb ihrer @layer-Kette) und setzt CSS aus Regeln wieder zusammen.
 * Grundlage für Dedup (Fragmente) und Icon-Split.
 */
import postcss from 'postcss';

/** @typedef {{ layers: string[], css: string, selector: string, id: string }} Rule */

/**
 * @param {string} css
 * @returns {Rule[]}
 */
export function splitRules(css) {
	const root = postcss.parse(css.replace(/^﻿/, ''));
	/** @type {Rule[]} */
	const rules = [];
	const visit = (container, layers) => {
		container.each((node) => {
			if (node.type === 'atrule' && node.name === 'layer' && node.nodes) {
				visit(node, [...layers, node.params]);
			} else if (node.type === 'rule' || node.type === 'atrule') {
				const text = node.toString().replace(/\s+/g, ' ').trim();
				const selector = node.type === 'rule' ? node.selector : `@${node.name} ${node.params}`;
				rules.push({ layers, css: text, selector, id: `${layers.join('>')}|${text}` });
			}
		});
	};
	visit(root, []);
	return rules;
}

/**
 * Setzt Regeln wieder zu CSS zusammen; aufeinanderfolgende Regeln derselben Layer-Kette teilen sich einen @layer-Block.
 * @param {Rule[]} rules
 */
export function joinRules(rules) {
	let out = '';
	let i = 0;
	while (i < rules.length) {
		const key = rules[i].layers.join('>');
		let body = '';
		while (i < rules.length && rules[i].layers.join('>') === key) {
			body += rules[i].css;
			i++;
		}
		const layers = key === '' ? [] : key.split('>');
		out += layers.reduceRight((inner, layer) => `@layer ${layer}{${inner}}`, body);
	}
	return out;
}

/** Icon-Klassen fremder Icon-Fonts (Font Awesome, Codicons) im GLOBAL-Sheet von theme-default. */
export const isIconRule = (rule) =>
	/(^|[\s,.])(fa[a-z]?|fa-[\w-]+|codicon[\w-]*)\b|@keyframes fa-|@font-face/.test(rule.selector) && !/kol-/.test(rule.selector);

/** Glyph-Regel eines Codicons (`.codicon-add:before{content:…}`), sonst null. */
const codiconGlyphs = (rule) => {
	const names = [...rule.selector.matchAll(/\.codicon-([a-z0-9-]+):before/g)].map((m) => m[1]);
	return names.length > 0 && names.length === rule.selector.split(',').length ? names : null;
};

/**
 * GLOBAL mit Icon-Pack-Opt-in: Font Awesome entfällt (Opt-in der App), Codicons bleiben nur mit den Glyphen der
 * genutzten Icons (Basisregeln wie `.codicon`, Animationen und Modifier bleiben vollständig).
 * @param {Rule[]} rules Regeln des GLOBAL-Sheets
 * @param {string[]} codicons genutzte Codicon-Namen
 */
export const withIconSubset = (rules, codicons) => {
	const used = new Set(codicons);
	return rules.filter((rule) => {
		if (!isIconRule(rule)) return true;
		if (!/codicon/.test(rule.selector)) return false;
		const glyphs = codiconGlyphs(rule);
		return glyphs === null || glyphs.some((name) => used.has(name));
	});
};
