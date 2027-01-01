import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackageDir } from '@semmetree/codegen/grammars';
import { createEngine } from '@semmetree/common';
import { fillsSlot } from '@semmetree/common/utils';
import { armAdmits, armsAfter } from '@semmetree/model/arms';
import type { StructureTable } from '@semmetree/types';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries } from '../src/validate/common.ts';

type Member = (...args: readonly unknown[]) => unknown;
type Edited = Readonly<Record<string, Member | undefined>> & { readonly $type: number; readonly $with: Readonly<Record<string, Member>> };

interface Edit {
	readonly name: string;
	readonly loses: boolean;
	readonly run: () => unknown;
}

const FORMS_NO_CORPUS_HOLDS: Readonly<Record<string, readonly string[]>> = {
	java: ['class A { B<? super C> d; }\n']
};

const NO_ARM = /which no arm of its choice admits/;

const structures = Object.fromEntries(
	await Promise.all(allGrammars().map(async (grammar) => [grammar, ((await import(join(grammarPackageDir(grammar), 'src/utils.ts'))) as { structure: StructureTable }).structure] as const))
);
const withArms = allGrammars().filter((grammar) => Object.values(structures[grammar]!).some((row) => row.arms !== undefined));

function* edits(parse: (source: string) => { $query(): { $descendants: Iterable<unknown> } }, grammar: string): Generator<Edit> {
	const seen = new Set<string>();
	const samples: { readonly node: Edited; readonly filled: readonly string[] }[] = [];
	const donors = new Map<string, unknown>();
	for (const source of [...loadCorpusEntries(grammar).map((entry) => entry.source), ...(FORMS_NO_CORPUS_HOLDS[grammar] ?? [])]) {
		for (const node of parse(source).$query().$descendants as Iterable<Edited>) {
			const row = structures[grammar]![node.$type];
			if (row?.arms === undefined) continue;
			const filled = [...new Map(row.arms.flatMap(([holds]) => holds)).values()].filter((slot) => fillsSlot(node[slot]?.()));
			for (const slot of filled) if (!donors.has(`${node.$type}.${slot}`)) donors.set(`${node.$type}.${slot}`, node[slot]!());
			const key = `${node.$type}:${filled.join()}`;
			if (!seen.has(key)) samples.push({ node, filled });
			seen.add(key);
		}
	}
	for (const { node, filled } of samples) {
		const { kind, arms } = structures[grammar]![node.$type]!;
		const rows = arms!.map(([holds, needs]) => [holds.map(([, slot]) => slot), needs.map((key) => new Map(holds).get(key)!)] as const);
		const admits = (slots: readonly string[]): boolean => rows.some(([holds, needs]) => armAdmits(needs, (slot) => holds.includes(slot), slots));
		if (!admits(filled)) continue;
		const own = filled[0];
		const set = (on: Edited, slot: string, value: unknown): unknown => (Array.isArray(value) ? on.$with[slot]!(...value) : on.$with[slot]!(value));
		const subjects: readonly (readonly [string, Edited])[] = own === undefined ? [['parsed', node]] : [['parsed', node], ['built', set(node, own, node[own]!()) as Edited]];
		for (const [state, on] of subjects) {
			for (const slot of new Set(rows.flatMap(([holds]) => holds))) {
				if (on.$with[slot] === undefined) continue;
				const donor = donors.get(`${node.$type}.${slot}`);
				const name = `${state} ${kind} filling ${filled.join(', ') || 'nothing'}`;
				yield { name: `${name}: ${slot} emptied`, loses: !admits(armsAfter(rows, filled, slot, false)), run: () => set(on, slot, Array.isArray(donor) ? [] : undefined) };
				if (donor !== undefined) yield { name: `${name}: ${slot} filled`, loses: !admits(armsAfter(rows, filled, slot, true)), run: () => set(on, slot, donor) };
			}
		}
	}
}

const refusals = async (grammar: string, nodeStorage: 'arena' | 'object', verifyStructure: 'runtime' | undefined): Promise<{ readonly lost: string[]; readonly refused: string[] }> => {
	using engine = await createEngine(await languageByName(grammar), { nodeStorage, ...(verifyStructure === undefined ? {} : { verifyStructure }) });
	const lost: string[] = [];
	const refused: string[] = [];
	for (const { name, loses, run } of edits((source) => engine.parse(source) as never, grammar)) {
		if (loses) lost.push(name);
		try {
			run();
		} catch (error) {
			if (NO_ARM.test(String(error))) refused.push(name);
		}
	}
	return { lost, refused };
};

describe.each(withArms.flatMap((grammar) => (['arena', 'object'] as const).map((storage) => [grammar, storage] as const)))('%s, %s storage: a setter that leaves a node in no arm of its choice', (grammar, storage) => {
	it('is refused where structure is verified at run time', async () => {
		const { lost, refused } = await refusals(grammar, storage, 'runtime');
		expect(lost).not.toEqual([]);
		expect(refused).toEqual(lost);
	});

	it('writes what it was given by default', async () => {
		expect((await refusals(grammar, storage, undefined)).refused).toEqual([]);
	});
});
