import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO_ROOT } from '@semmetree/codegen/grammars';
import { parseTypeCheckDiagnostics, tsrsOutput } from '../../../codegen/src/typecheck.ts';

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

const slotOf = (node: unknown, slot: string): unknown => (isNode(node) && typeof node[slot] === 'function' ? (node[slot] as () => unknown)() : undefined);

const sameValue = (one: unknown, other: unknown): boolean =>
	Array.isArray(one) && Array.isArray(other)
		? one.length === other.length && one.every((item, index) => sameValue(item, other[index]))
		: one !== undefined && (one === other || (isNode(one) && isNode(other) && one.$type === other.$type && String(one) === String(other)));

/** The slots of `filled` to name in one config with the slot `key`. A config names a group or the keys inside it, so a group that holds `key` is left out, and so is each key inside a group that stays. */
export function slotsBeside(filled: readonly (readonly [key: string, value: unknown])[], key: string): readonly (readonly [key: string, value: unknown])[] {
	const holds = (group: unknown, name: string, value: unknown): boolean => sameValue(slotOf(group, name), value);
	const own = filled.find(([name]) => name === key)?.[1];
	const kept = filled.filter(([name, value]) => name === key || !holds(value, key, own));
	return kept.filter(([name, value]) => name === key || !kept.some(([group, held]) => group !== name && holds(held, name, value)));
}

/** The items of the list `value` holds, itself or through kinds with one filled slot each. */
export function itemsWithin(value: unknown): readonly Node[] | undefined {
	if (!isNode(value)) return undefined;
	const slots = slotsOf(value);
	if (slots.length !== 1) return undefined;
	const [[, held]] = slots as readonly [readonly [string, unknown]];
	return Array.isArray(held) ? (held.length > 0 && held.every(isNode) ? held : undefined) : itemsWithin(held);
}

/** What `print` writes, without its spacing, or the error it throws. */
export function outcomeOf(print: () => unknown): string {
	try {
		return written(String(print()));
	} catch (error) {
		return `throws: ${(error as Error).message.slice(0, 120)}`;
	}
}

type Slots = readonly (readonly [key: string, value: unknown])[];

/** The slots of `filled` that `build` takes beside `key`: without those it fills itself, as a raw string's end, whose length its content decides. */
export function takenSlots(build: Builder, filled: Slots, key: string): Slots {
	const [, refused] = /^throws: \w+: undeclared config key '(\w+)'/.exec(outcomeOf(() => build(Object.fromEntries(filled)))) ?? [];
	const kept = filled.filter(([name]) => name === key || name !== refused);
	return kept.length === filled.length ? filled : takenSlots(build, kept, key);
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
	"import { createEngine } from '@semmetree/common';",
	'type Item<V> = V extends readonly unknown[] ? { [I in keyof V]: NonNullable<V[I]> } : NonNullable<V>;',
	'type Slot<N, K extends keyof N> = N[K] extends (...args: never[]) => infer R ? Item<NonNullable<R>> : never;',
	'type Taken<V, S> = V extends S ? V : never;',
	'type At<C, K extends PropertyKey> = C extends unknown ? (K extends keyof C ? C[K] : never) : never;',
	"const { build, kinds } = await createEngine(lang, { verifyStructure: 'runtime' });"
];

export function refusals(grammar: string, calls: readonly Call[]): ReadonlySet<Call> {
	const dir = mkdtempSync(join(tmpdir(), 'semmetree-typed-calls-'));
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
			paths: { '@grammar': at(`${grammar}/src/types.ts`), '@grammar/index': at(`${grammar}/src/index.ts`), '@semmetree/types': at('types/src/index.ts'), '@semmetree/common': at('common/src/index.ts') }
		};
		writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: ['calls.ts'] }));
		writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
		writeFileSync(join(dir, 'calls.ts'), `${[...HEAD, ...calls.map(({ text }) => text)].join('\n')}\n`);
		const errors = parseTypeCheckDiagnostics(tsrsOutput(['-p', dir], REPO_ROOT)).filter(({ file }) => file?.endsWith('/calls.ts') === true);
		const lines = errors.map(({ line }) => line! - HEAD.length - 1);
		const inPrelude = lines.findIndex((line) => line < 0);
		if (inPrelude >= 0) throw new Error(`the prelude does not compile: ${errors[inPrelude]!.head}`);
		return new Set(lines.map((line) => calls[line]!));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

export const calleeOf = (kind: string): string => kind[0]!.toLowerCase() + kind.slice(1);
export const slotType = (kind: string, key: string): string => `null as never as Slot<T.${kind}.Bound, '${key}'>`;
export const itemType = (kind: string, key: string, item: string): string => `null as never as Extract<Slot<T.${kind}.Bound, '${key}'>[number], { readonly $type: typeof kinds.${item} }>`;
export const typedSlot = (kind: string, key: string): string => `${key}: ${slotType(kind, key)}`;
