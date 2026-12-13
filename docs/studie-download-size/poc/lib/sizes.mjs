import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

/** Größe roh, gzip -9 und Brotli q11 (statisch vorkomprimiert). */
export const sizes = (buf) => ({
	raw: buf.length,
	gzip: gzipSync(buf, { level: 9 }).length,
	brotli: brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
});
