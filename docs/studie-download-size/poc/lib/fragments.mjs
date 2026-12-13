/**
 * Dedup per Fragmenten: Regeln, die mehrere Komponenten-Sheets identisch enthalten, werden zu gemeinsamen Sheets.
 *
 * Kaskadensicherheit: Jede Komponente bekommt eine geordnete Liste von Fragmenten, deren Verkettung exakt die
 * ursprüngliche Regelreihenfolge der Komponente ergibt (verifiziert in verify()). Die @layer-Reihenfolge legt KoliBri
 * im Basis-CSS jeder Komponente fest (`@layer kol-a11y, …, kol-theme-component, …;`), sie hängt also nicht davon ab,
 * in welchem adoptierten Sheet eine Regel steht.
 */
import { joinRules, splitRules } from './css-rules.mjs';

const GLOBAL_KEYS = new Set(['GLOBAL', 'PROPERTIES']);

/**
 * @param {Record<string, string>} map Theme-Map (Tag → CSS)
 * @param {{ minFragmentBytes?: number }} [options] kleinere gemeinsame Fragmente werden wieder in die Komponente kopiert
 */
export function buildFragments(map, options = {}) {
	const minFragmentBytes = options.minFragmentBytes ?? 0;
	/** @type {Map<string, import('./css-rules.mjs').Rule>} */
	const ruleById = new Map();
	/** @type {Record<string, string[]>} */
	const seq = {};
	for (const [key, css] of Object.entries(map)) {
		if (GLOBAL_KEYS.has(key)) continue;
		const rules = splitRules(css);
		// Doppelte Regel innerhalb eines Sheets: die letzte Position entscheidet die Kaskade, die frühere ist wirkungslos.
		const lastIndex = new Map(rules.map((r, i) => [r.id, i]));
		seq[key] = rules.filter((r, i) => lastIndex.get(r.id) === i).map((r) => (ruleById.set(r.id, r), r.id));
	}

	// Reihenfolge-Konflikte auflösen: Steht eine Regel in Komponente A vor X, in B aber hinter X, kann sie nicht in einem
	// gemeinsamen Sheet stehen, ohne eine der beiden Kaskaden zu verändern. Solche Regeln bleiben komponenteneigen (id#KEY).
	{
		const graph = new Map();
		const reaches = (from, to) => {
			const stack = [from];
			const seen = new Set();
			while (stack.length > 0) {
				const x = stack.pop();
				if (x === to) return true;
				if (seen.has(x)) continue;
				seen.add(x);
				for (const y of graph.get(x) ?? []) stack.push(y);
			}
			return false;
		};
		const keysBySize = Object.keys(seq).sort((a, b) => seq[b].length - seq[a].length);
		for (const key of keysBySize) {
			const ids = seq[key];
			for (let i = 1; i < ids.length; i++) {
				const a = ids[i - 1];
				let b = ids[i];
				if (reaches(b, a)) {
					const priv = `${b}#${key}`;
					ruleById.set(priv, ruleById.get(b));
					ids[i] = b = priv;
				}
				if (!graph.has(a)) graph.set(a, new Set());
				graph.get(a).add(b);
			}
		}
	}

	// Rangfolge über alle Komponenten (topologische Sortierung der Vorgänger-Beziehungen).
	const succ = new Map();
	const indeg = new Map();
	const firstSeen = new Map();
	let n = 0;
	for (const ids of Object.values(seq)) {
		ids.forEach((id) => {
			if (!firstSeen.has(id)) firstSeen.set(id, n++);
			if (!indeg.has(id)) indeg.set(id, 0);
		});
		for (let i = 1; i < ids.length; i++) {
			const a = ids[i - 1];
			const b = ids[i];
			if (!succ.has(a)) succ.set(a, new Set());
			if (!succ.get(a).has(b)) {
				succ.get(a).add(b);
				indeg.set(b, indeg.get(b) + 1);
			}
		}
	}
	const ready = [...indeg].filter(([, d]) => d === 0).map(([id]) => id);
	const rank = new Map();
	while (ready.length > 0) {
		ready.sort((x, y) => firstSeen.get(x) - firstSeen.get(y));
		const id = ready.shift();
		rank.set(id, rank.size);
		for (const s of succ.get(id) ?? []) {
			indeg.set(s, indeg.get(s) - 1);
			if (indeg.get(s) === 0) ready.push(s);
		}
	}
	const cyclic = indeg.size - rank.size;
	if (cyclic > 0) throw new Error(`Reihenfolge-Zyklus über ${cyclic} Regeln – Fragmente nicht kaskadensicher bildbar`);

	// Eigentümer je Regel.
	const owners = new Map();
	for (const [key, ids] of Object.entries(seq)) for (const id of ids) (owners.get(id) ?? owners.set(id, new Set()).get(id)).add(key);
	const ownerSig = (id) => [...owners.get(id)].sort().join(',');

	// Fragment-Grenzen: Eine Regel beginnt ein neues Fragment, wenn bei irgendeinem Eigentümer der Vorgänger eine andere
	// Eigentümermenge hat (oder fehlt). So ist jedes Fragment in jeder Komponente ein zusammenhängender Block.
	const breaksBefore = new Set();
	for (const ids of Object.values(seq)) {
		for (let i = 0; i < ids.length; i++) {
			if (i === 0 || ownerSig(ids[i - 1]) !== ownerSig(ids[i])) breaksBefore.add(ids[i]);
		}
	}
	/** @type {Map<string, string[]>} Fragment-ID → Regel-IDs */
	const fragments = new Map();
	const fragmentOf = new Map();
	const ordered = [...rank.keys()];
	let current = null;
	let currentSig = null;
	for (const id of ordered) {
		const sig = ownerSig(id);
		// Neues Fragment bei Grenze oder Wechsel der Eigentümermenge in globaler Reihenfolge.
		if (current === null || breaksBefore.has(id) || sig !== currentSig || !isNextInAllOwners(seq, owners.get(id), fragments.get(current).at(-1), id)) {
			current = `f${fragments.size}`;
			currentSig = sig;
			fragments.set(current, []);
		}
		fragments.get(current).push(id);
		fragmentOf.set(id, current);
	}

	// Komponenten-Listen; kleine gemeinsame Fragmente und private Regeln werden zu einem komponenteneigenen Sheet verschmolzen.
	const fragCss = new Map([...fragments].map(([f, ids]) => [f, joinRules(ids.map((id) => ruleById.get(id)))]));
	const fragShared = (f) => owners.get(fragments.get(f)[0]).size > 1 && fragCss.get(f).length >= minFragmentBytes;
	/** @type {Record<string, string[]>} Komponente → Sheet-IDs (geteilt: fN, eigen: KEY#i) */
	const keys = {};
	/** @type {Map<string, string>} Sheet-ID → CSS */
	const sheets = new Map();
	for (const [key, ids] of Object.entries(seq)) {
		const list = [];
		let privateRules = [];
		const flush = () => {
			if (privateRules.length > 0) {
				const sid = `${key}#${list.length}`;
				sheets.set(sid, joinRules(privateRules));
				list.push(sid);
				privateRules = [];
			}
		};
		let lastFrag = null;
		for (const id of ids) {
			const f = fragmentOf.get(id);
			if (fragShared(f)) {
				if (f !== lastFrag) {
					flush();
					list.push(f);
					sheets.set(f, fragCss.get(f));
					lastFrag = f;
				}
			} else {
				privateRules.push(ruleById.get(id));
				lastFrag = null;
			}
		}
		flush();
		keys[key] = list;
	}
	return { keys, sheets, seq, ruleById };
}

function isNextInAllOwners(seq, ownerSet, prevId, id) {
	for (const key of ownerSet) {
		const ids = seq[key];
		const i = ids.indexOf(id);
		if (i === 0 || ids[i - 1] !== prevId) return false;
	}
	return true;
}

/**
 * Prüft, dass die Verkettung der Sheets jeder Komponente exakt die ursprüngliche (deduplizierte) Regelfolge ergibt.
 */
export function verify(result) {
	const problems = [];
	for (const [key, list] of Object.entries(result.keys)) {
		const rebuilt = splitRules(list.map((s) => result.sheets.get(s)).join('')).map((r) => r.id);
		const expected = result.seq[key].map((id) => result.ruleById.get(id).id);
		if (rebuilt.length !== expected.length || rebuilt.some((id, i) => id !== expected[i])) problems.push(key);
	}
	return problems;
}
