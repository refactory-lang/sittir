import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { compositionOf, kindModifiersOf, readVocabulary, VOCABULARY_DIR } from '@semmetree/codegen/bindings';
import { loadCorpusEntries } from '@semmetree/codegen/corpus';
import { type GrammarName, PORTABLE_TABLE_FILE } from '@semmetree/model/grammars';
import { type KindModifiers, needsSteps } from '@semmetree/model/kind-modifiers';
import { modifiersByPath, type PortableBuildTable } from '@semmetree/model/portable-table';
import type { Language, PortableLanguageAPI } from '@semmetree/types';
import { languageByName } from '../../src/languages.ts';
import { generatedTable } from '../../src/vocabulary/builds.ts';

const LANGUAGES: readonly GrammarName[] = ['csharp', 'go', 'java', 'python', 'rust', 'typescript'];
const STORAGES = ['object', 'arena'] as const;
const LONGEST_SOURCE = 4_000;

interface Structure {
	readonly $path: string;
	readonly $modifiers?: readonly string[];
}

interface Asked {
	readonly names: readonly string[];
	readonly fact?: string;
	readonly holds: (structure: Structure) => boolean;
}

const at = (from: any, names: readonly string[]): any => names.reduce((held, name) => held?.[name], from);
const isStructure = (value: unknown): value is Structure => typeof value === 'object' && value !== null && typeof (value as { readonly $path?: unknown }).$path === 'string';

const askedOf = ({ values, cases, listed }: KindModifiers): readonly Asked[] => {
	const heldAt = new Map(cases.map(({ path, held }) => [path, new Set(held)]));
	return [
		...values.map(({ segment, fact, beneath }, i) => ({ fact, names: beneath === undefined ? [segment] : [beneath, segment], holds: ({ $path }: Structure) => heldAt.get($path)?.has(i) === true })),
		...listed.map((name) => ({ names: [name], holds: ({ $modifiers }: Structure) => $modifiers?.includes(name) === true }))
	];
};

const vocabulary = await readVocabulary(VOCABULARY_DIR);

describe.each(LANGUAGES.flatMap((grammar) => STORAGES.map((storage) => [grammar, storage] as const)))('the modifier steps of the guards in %s, in %s storage', async (grammar, nodeStorage) => {
	const language = (await languageByName(grammar as string)) as Language<PortableLanguageAPI>;
	const direct: any = await createEngine(language, { nodeStorage });
	const portable: any = await createEngine(language, { api: 'portable', nodeStorage });
	afterAll(() => {
		direct.dispose();
		portable.dispose();
	});
	const kinds = [...kindModifiersOf(vocabulary.composedAs(compositionOf(grammar)), modifiersByPath(generatedTable<PortableBuildTable>(grammar, PORTABLE_TABLE_FILE)))].filter(([, kind]) => needsSteps(kind));
	const byPath = new Map(kinds.flatMap(([kind, modifiers]) => modifiers.cases.map(({ path }) => [path, { kind: kind.split('.'), asked: askedOf(modifiers) }] as const)));

	const built = (structure: Structure): unknown => {
		try {
			return at(portable.build, structure.$path.split('.'))(structure);
		} catch {
			return undefined;
		}
	};
	const read = loadCorpusEntries(grammar).flatMap(({ source }) => {
		if (source.length > LONGEST_SOURCE) return [];
		const root = direct.parse(source);
		return [root, ...root.$query().$descendants].flatMap((node) => {
			const structure = portable.project(node);
			return isStructure(structure) && byPath.has(structure.$path) ? [{ node, structure }] : [];
		});
	});

	it('agree with what a node reads as, for each modifier and for each two of them in both orders', () => {
		const wrong = new Set<string>();
		let compared = 0;
		for (const { node, structure } of read) {
			const { kind, asked } = byPath.get(structure.$path)!;
			const surfaces = [[direct.is.portable, node], [portable.is, node], [portable.is, structure], [portable.is, built(structure)]] as const;
			for (const [i, [is, value]] of surfaces.entries()) {
				const guard = at(is, kind);
				if (value === undefined || !guard(value)) continue;
				for (const [j, one] of asked.entries()) {
					const expected = one.holds(structure);
					compared++;
					if (at(guard, one.names)(value) !== expected) wrong.add(`${i} ${kind.join('.')} ${one.names.join('.')} is ${!expected}: ${JSON.stringify(structure).slice(0, 120)}`);
					for (const other of asked.slice(j + 1)) {
						if (one.fact !== undefined && one.fact === other.fact) continue;
						const both = expected && other.holds(structure);
						for (const names of [[...one.names, ...other.names], [...other.names, ...one.names]]) if (at(guard, names)(value) !== both) wrong.add(`${i} ${kind.join('.')} ${names.join('.')} is ${!both}: ${JSON.stringify(structure).slice(0, 120)}`);
					}
				}
			}
		}
		expect([...wrong]).toEqual([]);
		expect(compared).toBeGreaterThan(grammar === 'go' ? 10 : 200);
	});
});
