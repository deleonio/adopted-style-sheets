import { defineBuildConfig } from 'unbuild';

export default defineBuildConfig({
	entries: ['src/index', 'src/ssr-bundle'],
	clean: true,
	declaration: true,
	externals: ['lightningcss', 'postcss'],
	rollup: {
		emitCJS: true,
		esbuild: {
			minify: true,
		},
		inlineDependencies: true,
	},
});
