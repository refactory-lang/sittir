import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { allGrammars, grammarPackage, grammarPackageDir, topLayerPath } from '@semmetree/codegen/grammars';
import { BINDINGS_MODULE } from '@semmetree/model/grammars';

// No slot and no option takes a symbol, so a call that returns has ignored it.
const extra = Symbol('extra');

const CALLS: readonly (readonly unknown[])[] = [
	[...Array.from({ length: 8 }, () => undefined), extra],
	['a', undefined, extra],
	['a', {}, extra],
	[{}, {}, extra],
	[1, {}, extra]
];

type Builder = (...args: unknown[]) => unknown;

function builders(table: unknown, path: string, seen: Set<unknown>): (readonly [string, Builder])[] {
	if (seen.has(table) || table === null || (typeof table !== 'object' && typeof table !== 'function')) return [];
	seen.add(table);
	const own = typeof table === 'function' ? [[path, table as Builder] as const] : [];
	return [...own, ...Object.entries(table).flatMap(([key, held]) => builders(held, `${path}.${key}`, seen))];
}

const refusalOf = (build: Builder, args: readonly unknown[]): string | undefined => {
	try {
		build(...args);
		return undefined;
	} catch (error) {
		return (error as Error).message;
	}
};

const snake = (key: string): string => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

// `build.globalStatement.return` is refused as `global_statement.return`; a hidden kind keeps its `_`.
const misnamed = (path: string, refusal: string): boolean => {
	const named = /^(\S+): takes \d+ arguments?, not \d+$/.exec(refusal)?.[1];
	if (named === undefined) return false;
	const [, root, ...route] = path.split('.');
	return named.replace(/^_/, '') !== [snake(root!), ...route].join('.').replace(/^_/, '');
};

describe.each(allGrammars())('%s', (grammar) => {
	const portable = topLayerPath(grammarPackage(grammar)).endsWith(BINDINGS_MODULE);

	it('has no builder that drops an argument it has no place for, and names each by its path, under the runtime check', async () => {
		const language = ((await import(join(grammarPackageDir(grammar), 'src/index.ts'))) as { default: Parameters<typeof createEngine>[0] }).default;
		const dropped: string[] = [];
		const wrong: string[] = [];
		for (const api of ['default', 'strict', ...(portable ? ['portable'] : [])]) {
			using engine = (await createEngine(language, { api, verifyStructure: 'runtime' } as never)) as unknown as { readonly build: unknown } & Disposable;
			const all = builders(engine.build, 'build', new Set());
			expect(all.length).toBeGreaterThan(0);
			for (const [path, build] of all) {
				const refusals = CALLS.map((args) => refusalOf(build, args));
				if (refusals.includes(undefined)) dropped.push(`${api} ${path}`);
				const named = refusals.find((refusal) => refusal !== undefined && misnamed(path, refusal));
				if (named !== undefined && api !== 'portable') wrong.push(`${api} ${path}: ${named}`);
			}
		}
		expect(dropped).toEqual([]);
		expect(wrong).toEqual([]);
	});
});
