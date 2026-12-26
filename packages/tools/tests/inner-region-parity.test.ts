// A built node is empty when nothing is stored inside its kind's inner gap
// (`TriviaFacts.innerRegions`); a parsed node is empty when no child of it
// holds sides, which its tree answers. Every parsed node of a kind with an
// inner side, across each grammar's corpus, must get the same answer from
// both, so the stored rule and the parsed rule cannot drift. A node known to
// disagree is named with its reason, and must still disagree, so a fix
// retires it.
import { describe, expect, it } from 'vitest';
import type { AnyUntypedNode, TriviaFacts } from '@sittir/types';
import { createEngine } from '@sittir/common';
import { isCoordinate, isEmptyNode, storesNothingIn } from '@sittir/common/utils';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries, loadKindIdFromName, loadLanguageForGrammar, loadNodeModel, loadSlotAccessorOf, readNodeModelFile, walkWrappedTree } from '../src/validate/common.ts';

const nativeCountsAnywhere = (child: string): string => `the tree counts a named child anywhere in the node, here ${child}, where the inner gap holds nothing`;

const KNOWN: Readonly<Record<string, Readonly<Record<string, string>>>> = {
	go: { 'Switch statements: expression_switch_statement': nativeCountsAnywhere('the value before the opening brace') },
	scm: { 'Missing keyword: missing_node': nativeCountsAnywhere('a capture after the closing paren') }
};

describe.each(['go', 'java', 'python', 'rust', 'scm', 'typescript'])('%s: inner-gap emptiness agrees with the parsed rule', (grammar) => {
	it('gives every parsed node of an inner kind in the corpus the answer its tree gives', async () => {
		const language = await languageByName(grammar);
		using engine = await createEngine(language, { nodeStorage: 'object' });
		const { hooks } = (await import(`@sittir/${grammar}/api`)) as { hooks: { trivia: TriviaFacts } };
		const regions = hooks.trivia.innerRegions;
		const accessorOf = await loadSlotAccessorOf(grammar);
		const known = KNOWN[grammar] ?? {};
		const disagreeing = new Set<string>();
		let checked = 0;
		for (const entry of loadCorpusEntries(grammar)) {
			walkWrappedTree(engine.parse(entry.source, { depth: Infinity }), accessorOf, (node) => {
				if (isCoordinate(node) || typeof node.$type !== 'number') return;
				const region = regions.get(node.$type);
				if (region === undefined) return;
				checked++;
				const parsed = isEmptyNode(node as AnyUntypedNode);
				if (storesNothingIn(node as AnyUntypedNode, region, hooks.trivia.namedUnits) !== parsed) {
					disagreeing.add(`${entry.name}: ${hooks.trivia.kindName(node.$type)}`);
				}
			});
		}
		expect(checked).toBeGreaterThan(0);
		expect([...disagreeing].filter((at) => !(at in known))).toEqual([]);
		expect(Object.keys(known).filter((at) => !disagreeing.has(at)), 'named exceptions that now agree').toEqual([]);
	});
});

describe('regex: no kind has an inner side', () => {
	it('has no inner regions, so the parity check has nothing of regex to read', async () => {
		const { hooks } = (await import('@sittir/regex/api')) as { hooks: { trivia: TriviaFacts } };
		expect([...hooks.trivia.innerRegions], 'regex has a kind with an inner side: move regex back into the parity check').toEqual([]);
	});
});

interface EnumNode {
	readonly kind: string;
	readonly modelType?: string;
	readonly members?: readonly { readonly kind: string }[];
}

const enumNodes = (grammar: string): readonly EnumNode[] => {
	const { nodes } = JSON.parse(readNodeModelFile(grammar)!) as { readonly nodes: readonly EnumNode[] | Readonly<Record<string, EnumNode>> };
	return Object.values(nodes).filter(({ modelType }) => modelType === 'enum');
};

describe.each(['go', 'java', 'python', 'regex', 'rust', 'scm', 'typescript'])('%s: the named units stand for the nodes the parser names', (grammar) => {
	it('holds exactly the unit kind ids the parser marks named and visible, and the members of the enum kinds it marks so', async () => {
		const { language } = await loadLanguageForGrammar(grammar);
		const { hooks } = (await import(`@sittir/${grammar}/api`)) as { hooks: { trivia: TriviaFacts } };
		const kindId = await loadKindIdFromName(grammar);
		const isNamed = (id: number): boolean => language.nodeTypeIsNamed(id) && language.nodeTypeIsVisible(id);
		const units = [...(await loadNodeModel(grammar)).unitKinds].map(kindId).filter(isNamed);
		const members = enumNodes(grammar).flatMap((node) => (isNamed(kindId(node.kind)) ? (node.members ?? []).map((member) => kindId(member.kind)) : []));
		expect([...hooks.trivia.namedUnits].sort((a, b) => a - b)).toEqual([...new Set([...units, ...members])].sort((a, b) => a - b));
	});
});
