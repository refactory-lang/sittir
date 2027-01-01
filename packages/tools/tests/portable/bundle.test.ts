import { build, type Metafile } from 'esbuild';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const PACKAGE = resolve(import.meta.dirname, '../../../python');
const PORTABLE_MODULE = /python\/src\/portable\/(?:build|index|is|paths|project|query|structures)\.ts$/;

async function bundled(contents: string): Promise<{ readonly upFront: readonly string[]; readonly later: readonly string[] }> {
	const { metafile } = await build({
		stdin: { contents, resolveDir: PACKAGE, loader: 'ts', sourcefile: 'entry.ts' },
		bundle: true,
		splitting: true,
		format: 'esm',
		platform: 'node',
		target: 'node26',
		outdir: 'out',
		write: false,
		metafile: true,
		external: ['*.node'],
		logLevel: 'error'
	});
	const outputs: Metafile['outputs'] = metafile.outputs;
	const entry = Object.keys(outputs).find((path) => outputs[path]!.entryPoint?.endsWith('entry.ts'))!;
	const upFront = new Set<string>();
	const visit = (path: string): void => {
		if (upFront.has(path)) return;
		upFront.add(path);
		for (const { kind, path: held } of outputs[path]!.imports) if (kind === 'import-statement' && outputs[held] !== undefined) visit(held);
	};
	visit(entry);
	const portableIn = (paths: Iterable<string>): string[] =>
		[...new Set([...paths].flatMap((path) => Object.entries(outputs[path]!.inputs).flatMap(([input, { bytesInOutput }]) => (bytesInOutput > 0 && PORTABLE_MODULE.test(input) ? [input.replace(/^.*\/portable\//, '')] : []))))].sort();
	return { upFront: portableIn(upFront), later: portableIn(Object.keys(outputs).filter((path) => !upFront.has(path))) };
}

describe('what a bundle carries of the portable modules', () => {
	it.each([
		['the ordinary engine', '{}'],
		['the strict engine', "{ api: 'strict' }"]
	])('%s loads the guards up front, and what an engine or a portable surface reads later', async (_, options) => {
		const { upFront, later } = await bundled(`import python from './src/index.ts';\nusing engine = await python.createEngine(${options});\nconsole.log(engine.parse('x').$type);\n`);
		expect(upFront).toEqual(['is.ts', 'paths.ts']);
		expect(later).toEqual(['build.ts', 'project.ts', 'query.ts', 'structures.ts']);
	});

	it('an ordinary engine that builds through the portable builders carries them, its guards and no projection', async () => {
		const { upFront } = await bundled(
			"import python from './src/index.ts';\nimport { scopeBuilders } from '@semmetree/common/engine';\nimport { portableBuild } from './src/portable/build.ts';\nusing engine = await python.createEngine();\nconsole.log(String(engine.render(scopeBuilders(engine, portableBuild).statement.empty())));\n"
		);
		expect(upFront).toEqual(['build.ts', 'is.ts', 'paths.ts']);
	});

	it('a module that imports the projection and uses none of it carries nothing of it', async () => {
		const { upFront } = await bundled("import { project } from './src/portable/project.ts';\nexport const other = 1;\n");
		expect(upFront).toEqual([]);
	});
});
