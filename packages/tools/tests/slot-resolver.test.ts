import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { LanguageSlots, StructureTable } from '@semmetree/types';
import { allGrammars, grammarPackageDir } from '@semmetree/codegen/grammars';
import { slotTableOf } from '@semmetree/model/slot-rows';

interface Draft {
	hasDraft(kind: number): boolean;
	holdsText(kind: number, slot: string): boolean;
	settingKey(kind: number, slot: string): string | undefined;
}

/** The loose builders of a grammar, each module split at its slot resolver: `coerce.ts`, and `comments.ts` where the grammar has one. */
function looseModules(src: string): readonly (readonly [builders: string, resolver: string])[] {
	return (['coerce', 'comments'] as const).map((name) => join(src, 'factories', `${name}.ts`)).filter((path) => existsSync(path)).map((path) => {
		const [builders, resolver] = readFileSync(path, 'utf8').split(/export function resolve(?:Comment)?Slot\(/);
		return [builders!, resolver!];
	});
}

function casesOf(resolvers: readonly string[]): ReadonlyMap<string, ReadonlySet<string>> {
	const cases = new Map<string, Set<string>>();
	let slots = new Set<string>();
	for (const [, kind, slot] of resolvers.join('\n').matchAll(/^\t+case (?:TSKindId\.(\w+)|'([^']+)'):$/gm)) {
		if (kind === undefined) slots.add(slot!);
		else cases.set(kind, (slots = new Set()));
	}
	return cases;
}

describe.each(allGrammars())("what a slot of %s's drafts takes", (grammar) => {
	const at = (file: string): string => join(grammarPackageDir(grammar), 'src', file);
	const load = async <T>(file: string): Promise<T> => (await import(pathToFileURL(at(file)).href)) as T;

	it('is what the loose builder makes of it, but for an option, a stored text and a kind without a loose builder, whose values stay as they are', async () => {
		const { TSKindId } = await load<{ readonly TSKindId: Readonly<Record<number, string>> }>('kinds.ts');
		const draft = await load<Draft>('draft/build.ts');
		const slots = await load<LanguageSlots>('slots.ts');
		const { structure } = await load<{ readonly structure: StructureTable }>('utils.ts');
		const { resolveSlot, ...builders } = await load<Record<string, unknown> & { resolveSlot(kind: number, slot: string, value: unknown): unknown }>('factories/coerce.ts');
		const cases = casesOf(looseModules(at('.')).map(([, resolver]) => resolver));
		const reason = (kind: number, slot: string): string | undefined => {
			if (draft.settingKey(kind, slot) !== undefined || structure[kind]?.options?.includes(slot) === true) return 'an option';
			if (draft.holdsText(kind, slot)) return 'a stored text';
			return `coerceTo${TSKindId[kind]}` in builders ? undefined : 'a kind without a loose builder';
		};
		const rows = Object.entries(slotTableOf(slots)).flatMap(([id, held]) => (draft.hasDraft(Number(id)) ? held.map(([slot]) => [Number(id), slot] as const) : []));
		const [answered, left] = [true, false].map((has) => rows.filter(([kind, slot]) => (cases.get(TSKindId[kind]!)?.has(slot) === true) === has));
		expect(answered!.length).toBeGreaterThan(0);
		expect(left!.filter(([kind, slot]) => reason(kind, slot) === undefined).map(([kind, slot]) => `${TSKindId[kind]}.${slot}`)).toEqual([]);
		const value = { given: true };
		for (const [kind, slot] of left!) expect(resolveSlot(kind, slot, value)).toBe(value);
	});

	it('calls no function that no loose builder calls', () => {
		const called = (code: string): ReadonlySet<string> => new Set([...code.matchAll(/(?<!function )\b([\w.]+)(?=\(|,|\))/g)].map(([, name]) => name!).filter((name) => /^_|^F\.|^coerceTo/.test(name)));
		for (const [builders, resolver] of looseModules(at('.'))) {
			const known = called(builders);
			expect([...called(resolver)].filter((name) => !known.has(name))).toEqual([]);
		}
	});
});
