import { describe, expect, it } from 'vitest';
import { compositionOf, kindModifiersOf, readVocabulary, VOCABULARY_DIR } from '@semmetree/codegen/bindings';
import { type GrammarName, PORTABLE_TABLE_FILE } from '@semmetree/model/grammars';
import type { KindModifiers } from '@semmetree/model/kind-modifiers';
import { modifiersByPath, type PortableBuildTable } from '@semmetree/model/portable-table';
import { generatedTable } from '../../src/vocabulary/builds.ts';

const LANGUAGES: readonly GrammarName[] = ['csharp', 'go', 'java', 'python', 'rust', 'typescript'];

const vocabulary = await readVocabulary(VOCABULARY_DIR);
const listedBy = new Map(LANGUAGES.map((grammar) => [grammar, modifiersByPath(generatedTable<PortableBuildTable>(grammar, PORTABLE_TABLE_FILE))] as const));
const modifiers = new Map(LANGUAGES.map((grammar) => [grammar, kindModifiersOf(vocabulary.composedAs(compositionOf(grammar)), listedBy.get(grammar)!)] as const));

const kindOf = (grammar: GrammarName, path: string): KindModifiers => modifiers.get(grammar)!.get(path)!;
const valuesOf = (grammar: GrammarName, path: string): readonly string[] => kindOf(grammar, path).values.map(({ segment, beneath }) => (beneath === undefined ? segment : `${beneath}.${segment}`));

describe('the modifiers of a kind', () => {
	it('are the values its paths keep and the names they list in $modifiers', () => {
		expect(valuesOf('typescript', 'declaration.member.method')).toEqual(['private', 'private_name', 'protected', 'public', 'static']);
		expect(kindOf('typescript', 'declaration.member.method').listed).toEqual(expect.arrayContaining(['async', 'generator', 'override']));
		expect(valuesOf('typescript', 'declaration.member.field')).toEqual(expect.arrayContaining(['definite', 'optional']));
		expect(valuesOf('python', 'declaration.member.method')).toEqual(['private_name', 'class', 'static']);
	});

	it('hold a narrower value beneath its wider one', () => {
		expect(valuesOf('rust', 'declaration.function')).toEqual(expect.arrayContaining(['public', 'public.restricted']));
		expect(valuesOf('rust', 'declaration.function')).not.toContain('restricted');
	});

	it('name a wider value that no form has on its own, for the narrower one beneath it', () => {
		const field = kindOf('java', 'declaration.member.field');
		expect(field.unbuilt).toEqual([{ path: 'declaration.member.field.protected', held: [valuesOf('java', 'declaration.member.field').indexOf('protected')] }]);
		expect(kindOf('csharp', 'declaration.member.field').unbuilt).toEqual([]);
	});

	it.each(LANGUAGES)('name no kind beneath a kind, in %s', (grammar) => {
		const segments = new Set([...modifiers.get(grammar)!.values()].flatMap(({ values }) => values.map(({ segment }) => segment)));
		for (const kind of ['abstract', 'init', 'record', 'signature']) expect(segments).not.toContain(kind);
	});

	it.each(LANGUAGES)('give every path of a kind by its values, each path once, in %s', (grammar) => {
		const given = [...modifiers.get(grammar)!].flatMap(([kind, { values, cases }]) =>
			cases.map(({ held: places, path }) => {
				const held = places.map((at) => values[at]!);
				expect(new Set(held.filter(({ beneath }) => beneath === undefined).map(({ fact }) => fact)).size, path).toBe(held.filter(({ beneath }) => beneath === undefined).length);
				expect(path.split('.').sort(), path).toEqual([...kind.split('.'), ...held.map(({ segment }) => segment)].sort());
				return path;
			})
		);
		expect(new Set(given).size).toBe(given.length);
		const built = [...listedBy.get(grammar)!].filter(([path, listed]) => vocabulary.kinds.get(path)?.fact !== undefined || listed.length > 0);
		expect(given).toEqual(expect.arrayContaining(built.map(([path]) => path)));
	});
});
