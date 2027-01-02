import { join } from 'node:path';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '@semmetree/codegen/grammars';

const BUILDERS = {
	csharp: 'buildAwaitExpression',
	go: 'buildGoStatement',
	java: 'buildThrowStatement',
	python: 'buildGlobalStatement',
	regex: 'buildLookaheadAssertion',
	rust: 'buildBreakExpression',
	scm: 'buildCapture',
	typescript: 'buildDebuggerStatement'
} as const;

async function bundled(grammar: string, module: 'raw' | 'coerce', builder: string): Promise<string> {
	const source = join(REPO_ROOT, 'packages', grammar, 'src/factories', `${module}.ts`);
	const { outputFiles } = await build({
		stdin: { contents: `export { ${builder} as wanted } from ${JSON.stringify(source)};`, resolveDir: REPO_ROOT, loader: 'ts' },
		bundle: true,
		write: false,
		format: 'esm',
		platform: 'node',
		target: 'node26',
		logLevel: 'error',
		external: ['*.node']
	});
	return outputFiles[0]!.text;
}

function declarationsOf(bundle: string): ReadonlyMap<string, string> {
	const starts = [...bundle.matchAll(/^(?:async )?(?:function\*?|var|let|const|class) ([\w$]+)/gm)];
	return new Map(starts.map((start, i) => [start[1]!, bundle.slice(start.index, starts[i + 1]?.index)]));
}

function reachedFrom(name: string, declarations: ReadonlyMap<string, string>): ReadonlySet<string> {
	const reached = new Set([name]);
	for (const at of reached) for (const [word] of declarations.get(at)?.matchAll(/[\w$]+/g) ?? []) if (declarations.has(word)) reached.add(word);
	return reached;
}

const isBuilder = (name: string, text: string): boolean => /^build[A-Z]/.test(name) && /^function|= \/\* @__PURE__ \*\/ dispatched\(|= dispatched\(/.test(text);
const isLooseBuilder = (name: string): boolean => /^_?coerceTo[A-Z]/.test(name);

async function heldBeside(grammar: string, module: 'raw' | 'coerce', builder: string, counts: (name: string, text: string) => boolean): Promise<{ readonly held: readonly string[]; readonly unreached: readonly string[] }> {
	const bundle = await bundled(grammar, module, builder);
	const declarations = declarationsOf(bundle);
	const wanted = /([\w$]+) as wanted/.exec(bundle)![1]!;
	const reached = reachedFrom(wanted, declarations);
	const held = [...declarations].filter(([name, text]) => counts(name, text)).map(([name]) => name);
	expect(held).toContain(wanted);
	return { held, unreached: held.filter((name) => !reached.has(name)) };
}

describe('a bundle of one strict builder', () => {
	it.each(Object.entries(BUILDERS))('%s: holds no builder function that %s does not reach', async (grammar, builder) => {
		const { held, unreached } = await heldBeside(grammar, 'raw', builder, isBuilder);
		expect(unreached).toEqual([]);
		expect(held.length).toBeLessThan(40);
	});
});

describe('a bundle of one loose builder', () => {
	it.each(Object.entries(BUILDERS).map(([grammar, builder]) => [grammar, builder.replace(/^build/, 'coerceTo')] as const))('%s: holds no builder, strict or loose, that %s does not reach', async (grammar, coercer) => {
		const { unreached } = await heldBeside(grammar, 'coerce', coercer, (name, text) => isBuilder(name, text) || isLooseBuilder(name));
		expect(unreached).toEqual([]);
	});
});

/** The files of a bundle that makes an engine: all of them, and those loaded before `createEngine` can build a node, which are the entry's and the hooks'. */
async function engineFiles(grammar: string): Promise<{ readonly all: readonly string[]; readonly atStart: readonly string[] }> {
	const source = join(REPO_ROOT, 'packages', grammar, 'src/index.ts');
	const { metafile } = await build({
		stdin: { contents: `import { createEngine } from '@semmetree/common';\nimport language from ${JSON.stringify(source)};\nexport const engine = createEngine(language);`, resolveDir: join(REPO_ROOT, 'packages', grammar), loader: 'ts' },
		bundle: true,
		splitting: true,
		write: false,
		metafile: true,
		outdir: join(REPO_ROOT, 'unwritten'),
		format: 'esm',
		platform: 'node',
		target: 'node26',
		logLevel: 'error',
		external: ['*.node']
	});
	const { outputs } = metafile;
	const inputsOf = (name: string): string[] => Object.keys(outputs[name]!.inputs);
	const atStart = new Set(Object.keys(outputs).filter((name) => outputs[name]!.entryPoint === '<stdin>' || inputsOf(name).some((input) => input.endsWith('/src/api.ts'))));
	for (const name of atStart) for (const { path, kind } of outputs[name]!.imports) if (kind === 'import-statement' && outputs[path] !== undefined) atStart.add(path);
	expect(atStart.size).toBeGreaterThan(1);
	return { all: Object.keys(outputs).flatMap(inputsOf), atStart: [...atStart].flatMap(inputsOf) };
}

describe('a bundle of an engine without the runtime check', () => {
	const module = (name: string) => (input: string) => input.endsWith(`/factories/${name}.ts`);

	it.each(Object.keys(BUILDERS))('%s: loads no argument count at its start', async (grammar) => {
		const { all, atStart } = await engineFiles(grammar);
		expect(all.filter(module('counts'))).toHaveLength(1);
		expect(atStart.filter(module('counts'))).toEqual([]);
	});

	it.each(Object.keys(BUILDERS))('%s: loads no loose builder at its start', async (grammar) => {
		const { all, atStart } = await engineFiles(grammar);
		expect(all.filter(module('coerce'))).toHaveLength(1);
		expect(atStart.filter(module('coerce'))).toEqual([]);
	});

	it.each(Object.keys(BUILDERS))('%s: loads, of the portable API, only the kind guards at its start', async (grammar) => {
		const { atStart } = await engineFiles(grammar);
		const portable = atStart.filter((input) => /(^|\/)common\/(src|dist)\/portable\//.test(input));
		expect(portable.filter((input) => !/\/(guards|slot-values)\.(ts|js)$/.test(input))).toEqual([]);
	});
});
