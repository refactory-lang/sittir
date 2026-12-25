// A node is empty when nothing it stores inside its kind's inner gap holds
// sides (`TriviaFacts.innerRegions`), whatever made it. Every node of a kind
// with an inner side, across each grammar's corpus and in both storages, is
// held to that one rule: the engine's guard gives its answer, and a node empty
// by its slots takes an inner comment and prints it, where every other refuses.
import { describe, expect, it } from 'vitest';
import type { AnyUntypedNode, TriviaFacts } from '@sittir/types';
import { createEngine } from '@sittir/common';
import { isCoordinate, storesNothingIn } from '@sittir/common/utils';
import { withDraft } from '../../common/src/with-draft.ts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries, loadKindIdFromName, loadLanguageForGrammar, loadNodeModel, loadSlotAccessorOf, walkWrappedTree } from '../src/validate/common.ts';

const INNER_COMMENT: Readonly<Record<string, string>> = { python: '# inner', rust: '/* inner */', scm: '; inner', typescript: '/* inner */' };

type Sided = { readonly $trivia: { with(sides: { readonly inner: readonly string[] }): unknown } };
type Rendered = { $render(): unknown };

const outcome = (edit: () => unknown): string => {
	try {
		return String(edit());
	} catch (error) {
		return `refused: ${(error as Error).message}`;
	}
};

describe.each(['python', 'rust', 'scm', 'typescript'])('%s: one rule for an empty node', (grammar) => {
	it.each(['object', 'arena'] as const)('gives a node of an inner kind an inner comment exactly when it is empty by its slots, in %s storage', async (nodeStorage) => {
		const language = await languageByName(grammar);
		using engine = await createEngine(language, { nodeStorage });
		const { hooks } = (await import(`@sittir/${grammar}/api`)) as { hooks: { trivia: TriviaFacts } };
		const { innerRegions, namedUnits } = hooks.trivia;
		const accessorOf = await loadSlotAccessorOf(grammar);
		const comment = INNER_COMMENT[grammar]!;
		const wrong: string[] = [];
		const seen = { empty: 0, full: 0 };
		for (const entry of loadCorpusEntries(grammar)) {
			walkWrappedTree(engine.parse(entry.source, { depth: Infinity }), accessorOf, (node) => {
				if (isCoordinate(node) || typeof node.$type !== 'number') return;
				const region = innerRegions.get(node.$type);
				if (region === undefined) return;
				const at = `${entry.name}: ${hooks.trivia.kindName(node.$type)}`;
				const empty = storesNothingIn(node as AnyUntypedNode, region, namedUnits);
				seen[empty ? 'empty' : 'full']++;
				if (engine.isEmptyNode(node as never) !== empty) wrong.push(`${at}: empty by its slots is ${empty}, the guard says ${!empty}`);
				const printed = outcome(() => (withDraft(node as AnyUntypedNode, (draft) => void (draft as unknown as Sided).$trivia.with({ inner: [comment] })) as unknown as Rendered).$render());
				const refusal = `refused: trivia: ${hooks.trivia.kindName(node.$type)} is not empty; attach to a child with leading/trailing`;
				if (empty ? printed.startsWith('refused: ') || !printed.includes(comment) : printed !== refusal) wrong.push(`${at}: empty by its slots is ${empty}, the comment gives ${printed.slice(0, 160)}`);
			});
		}
		expect(seen.empty).toBeGreaterThan(0);
		expect(seen.full).toBeGreaterThan(0);
		expect(wrong).toEqual([]);
	});
});

describe('regex: no kind has an inner side', () => {
	it('has no inner regions, so the parity check has nothing of regex to read', async () => {
		const { hooks } = (await import('@sittir/regex/api')) as { hooks: { trivia: TriviaFacts } };
		expect([...hooks.trivia.innerRegions], 'regex has a kind with an inner side: move regex back into the parity check').toEqual([]);
	});
});

describe.each(['python', 'regex', 'rust', 'scm', 'typescript'])('%s: the named units are the units the parser names', (grammar) => {
	it('holds exactly the unit kind ids the parser marks named and visible', async () => {
		const { language } = await loadLanguageForGrammar(grammar);
		const { hooks } = (await import(`@sittir/${grammar}/api`)) as { hooks: { trivia: TriviaFacts } };
		const kindId = await loadKindIdFromName(grammar);
		const units = [...(await loadNodeModel(grammar)).unitKinds].map(kindId);
		const parserNamed = units.filter((id) => language.nodeTypeIsNamed(id) && language.nodeTypeIsVisible(id)).sort((a, b) => a - b);
		expect([...hooks.trivia.namedUnits].sort((a, b) => a - b)).toEqual(parserNamed);
	});
});
