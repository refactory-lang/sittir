import { join } from 'node:path';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '@sittir/codegen/grammars';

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

async function bundled(grammar: string, builder: string): Promise<string> {
	const raw = join(REPO_ROOT, 'packages', grammar, 'src/factories/raw.ts');
	const { outputFiles } = await build({
		stdin: { contents: `export { ${builder} as wanted } from ${JSON.stringify(raw)};`, resolveDir: REPO_ROOT, loader: 'ts' },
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

describe('a bundle of one strict builder', () => {
	it.each(Object.entries(BUILDERS))('%s: holds no builder function that %s does not reach', async (grammar, builder) => {
		const bundle = await bundled(grammar, builder);
		const declarations = declarationsOf(bundle);
		const wanted = /([\w$]+) as wanted/.exec(bundle)![1]!;
		const reached = reachedFrom(wanted, declarations);
		const builders = [...declarations].filter(([name, text]) => /^build[A-Z]/.test(name) && /^function|= \/\* @__PURE__ \*\/ dispatched\(|= dispatched\(/.test(text)).map(([name]) => name);
		expect(builders).toContain(wanted);
		expect(builders.filter((name) => !reached.has(name))).toEqual([]);
		expect(builders.length).toBeLessThan(40);
	});
});
