import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { REPO_ROOT } from '@sittir/codegen/grammars';

export const GRAMMARS = ['python', 'rust', 'typescript', 'go', 'java', 'csharp', 'scm'] as const;

export type Node = Record<string, unknown> & { readonly $type: number; readonly $with?: Record<string, unknown> };
export type Root = Node & { readonly $query: () => { readonly $descendants: Iterable<Node> } };
export type Builder = (...input: unknown[]) => unknown;
export const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).$type === 'number';
export const slotsOf = (node: Node): readonly (readonly [key: string, value: unknown])[] =>
	Object.keys(node.$with ?? {}).flatMap((key) => {
		const value = typeof node[key] === 'function' ? (node[key] as () => unknown)() : undefined;
		return value === undefined ? [] : [[key, value] as const];
	});

/** What `print` writes, without its spacing, or the error it throws. */
export function outcomeOf(print: () => unknown): string {
	try {
		return written(String(print()));
	} catch (error) {
		return `throws: ${(error as Error).message.slice(0, 120)}`;
	}
}

export const written = (text: string): string => text.replace(/\s+/g, '');

export interface Call {
	readonly what: string;
	readonly text: string;
	readonly build: () => unknown;
}

const HEAD = [
	"import type * as T from '@grammar';",
	"import lang from '@grammar/index';",
	"import { createEngine } from '@sittir/common';",
	'type Item<V> = V extends readonly unknown[] ? { [I in keyof V]: NonNullable<V[I]> } : NonNullable<V>;',
	'type Slot<N, K extends keyof N> = N[K] extends (...args: never[]) => infer R ? Item<NonNullable<R>> : never;',
	"const { build, kinds } = await createEngine(lang, { verifyStructure: 'runtime' });"
];

export function refusals(grammar: string, calls: readonly Call[]): ReadonlySet<Call> {
	const dir = mkdtempSync(join(tmpdir(), 'sittir-typed-calls-'));
	try {
		const at = (path: string): string[] => [join(REPO_ROOT, 'packages', path)];
		const compilerOptions = {
			strict: true,
			noEmit: true,
			allowImportingTsExtensions: true,
			target: 'esnext',
			module: 'esnext',
			moduleResolution: 'bundler',
			skipLibCheck: true,
			types: [],
			paths: { '@grammar': at(`${grammar}/src/types.ts`), '@grammar/index': at(`${grammar}/src/index.ts`), '@sittir/types': at('types/src/index.ts'), '@sittir/common': at('common/src/index.ts') }
		};
		writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: ['calls.ts'] }));
		writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
		writeFileSync(join(dir, 'calls.ts'), `${[...HEAD, ...calls.map(({ text }) => text)].join('\n')}\n`);
		const tsc = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin/tsc');
		const { stdout } = spawnSync(process.execPath, [tsc, '-p', dir, '--pretty', 'false'], { encoding: 'utf8', cwd: REPO_ROOT, maxBuffer: 1 << 28 });
		const lines = [...stdout.matchAll(/calls\.ts\((\d+),\d+\): error/g)].map(([, line]) => Number(line) - HEAD.length - 1);
		if (lines.some((line) => line < 0)) throw new Error(`the prelude does not compile: ${stdout.slice(0, 500)}`);
		return new Set(lines.map((line) => calls[line]!));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

export const calleeOf = (kind: string): string => kind[0]!.toLowerCase() + kind.slice(1);
export const slotType = (kind: string, key: string): string => `null as never as Slot<T.${kind}.Bound, '${key}'>`;
export const itemType = (kind: string, key: string, item: string): string => `null as never as Extract<Slot<T.${kind}.Bound, '${key}'>[number], { readonly $type: typeof kinds.${item} }>`;
export const typedSlot = (kind: string, key: string): string => `${key}: ${slotType(kind, key)}`;
