/**
 * Lädt die gemessenen Pakete von npm und zieht die Theme-Maps heraus (Tag → CSS), so wie register() sie erhält.
 *
 *   node extract-maps.mjs            → data/fink-map.json, data/default-map.json, data/chunks.json
 *
 * Messstand: @fink-ui/components 0.1.16 (Theme FINK = @public-ui/theme-default 5.0.0-beta.7 + Fink-Overrides).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { sizes } from './lib/sizes.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const DATA = path.join(HERE, 'data');
const PKG = path.join(HERE, '.packages');
fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(PKG, { recursive: true });

const PACKAGES = { fink: '@fink-ui/components@0.1.16', themeDefault: '@public-ui/theme-default@5.0.0-beta.7' };

const unpack = (spec) => {
	const file = execFileSync('npm', ['pack', spec, '--silent'], { cwd: PKG, encoding: 'utf8' }).trim().split('\n').pop();
	const dir = path.join(PKG, file.replace(/\.tgz$/, ''));
	fs.mkdirSync(dir, { recursive: true });
	execFileSync('tar', ['xzf', path.join(PKG, file), '-C', dir]);
	return path.join(dir, 'package');
};

const capture = (theme) => {
	let map;
	theme((_name, m) => ((map = m), _name));
	return map;
};

const defaultDir = unpack(PACKAGES.themeDefault);
const { DEFAULT } = await import(path.join(defaultDir, 'dist/index.mjs'));
fs.writeFileSync(path.join(DATA, 'default-map.json'), JSON.stringify(capture(DEFAULT)));

const finkDir = unpack(PACKAGES.fink);
// Der Theme-Chunk ist der, der FINK exportiert (Name mit Hash, deshalb gesucht).
const esm = path.join(finkDir, 'dist/esm');
fs.writeFileSync(
	path.join(finkDir, 'package.json'),
	JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(finkDir, 'package.json'), 'utf8')), type: 'module' }),
);
const chunkFile = fs.readdirSync(esm).find((f) => /export \{[^}]*\bFINK\b/.test(fs.readFileSync(path.join(esm, f), 'utf8')));
const { FINK } = await import(path.join(esm, chunkFile));
const finkMap = capture(FINK);
fs.writeFileSync(path.join(DATA, 'fink-map.json'), JSON.stringify(finkMap));

const chunks = {
	measuredAt: new Date().toISOString(),
	packages: PACKAGES,
	finkThemeChunk: { file: chunkFile, ...sizes(fs.readFileSync(path.join(esm, chunkFile))) },
	themeDefaultModule: { file: 'dist/index.mjs', ...sizes(fs.readFileSync(path.join(defaultDir, 'dist/index.mjs'))) },
};
fs.writeFileSync(path.join(DATA, 'chunks.json'), JSON.stringify(chunks, null, '\t'));
console.log(chunks);
