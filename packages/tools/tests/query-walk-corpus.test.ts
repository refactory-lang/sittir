// A query's walk returns the children a node's accessors return. Over every
// node of every parsed corpus entry, in both storages, `$children` and the
// accessors name the same nodes and units, each once, in the order the grammar
// writes the slots. A kind lists its accessors in that order too, except those
// `LISTED_APART` names, whose nodes the walk returns by their place in the
// source; there nodes and units are compared apart. A unit is a structural child where tree-sitter's own tree has a named
// token of its kind, or a named node that tokens of its kind alone spell, and
// none where its token is anonymous.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { allGrammars } from '@sittir/codegen/grammars';
import { byteLength } from '../../common/src/span.ts';
import { spanOf } from '../../common/src/utils.ts';
import { Labelled } from '../../common/tests/support/occurrences.ts';
import { requireGrammarModule } from '../src/grammar-internals.ts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries, loadLanguageForGrammar, treeParser, type TSNode } from '../src/validate/common.ts';

const LISTED_APART: Readonly<Record<string, readonly string[]>> = { csharp: ['InterpolatedStringExpression'] };

type Item = object | number;
type Span = { readonly start: number; readonly end: number };
interface Token extends Span {
	readonly kinds: readonly number[];
	readonly named: boolean;
	/** The kinds of the named node that this token spells, alone or with others of its own kind. */
	readonly spells: readonly number[];
}

const isHolder = (item: Item): item is { $query(): { readonly $children: Iterable<Item> } } => typeof item === 'object' && '$query' in item;
const nodesOf = (items: readonly Item[]): readonly object[] => items.filter((item) => typeof item === 'object');
const unitsOf = (items: readonly Item[]): readonly number[] => items.filter((item) => typeof item === 'number');
const placeOf = (node: object): Span => spanOf(node)!;
const isIn = (inner: Span, outer: Span): boolean => inner.start >= outer.start && inner.end <= outer.end;
/** Whether a child holds the token. One of no width at the child's edge may be the holder's own. */
const isWithin = (token: Span, child: Span): boolean => isIn(token, child) && !(token.start === token.end && (token.start === child.start || token.end === child.end));
const isNamedIn = (holder: number, token: Token): boolean => token.named || (token.spells.length > 0 && !token.spells.includes(holder));

const tokensOf = (root: TSNode, source: string): readonly Token[] => {
	const tokens: Token[] = [];
	const visit = (node: TSNode, spells: readonly number[]): void => {
		const kinds = [node.typeId, node.grammarId];
		tokens.push({ kinds, spells, named: node.isNamed, start: byteLength(source.slice(0, node.startIndex)), end: byteLength(source.slice(0, node.endIndex)) });
		const children = node.children.filter((child) => child !== null);
		const isSpelled = node.isNamed && !node.isError && children.every((child) => !child.isNamed && child.typeId === children[0]!.typeId);
		for (const child of children) visit(child, isSpelled ? kinds : []);
	};
	visit(root, []);
	return tokens;
};

describe.each(allGrammars())('a query walks what the accessors return: %s', (grammar) => {
	it.each(['arena', 'object'] as const)('every node of the parsed corpus, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(await languageByName(grammar), { nodeStorage });
		using parser = treeParser(await loadLanguageForGrammar(grammar));
		const { querySlots } = await requireGrammarModule(grammar, 'utils.ts');
		const listedApart = new Set<string>();
		const apart: string[] = [];
		let holders = 0;
		for (const { name, source } of loadCorpusEntries(grammar)) {
			const root = engine.parse(source) as object;
			using tree = parser.parse(source);
			const tokens = tokensOf(tree.root, source);
			const labelled = new Labelled({ kinds: engine.kinds as Record<string, number>, querySlots, root });
			const named = (items: readonly Item[]): string => items.map((item) => labelled.identityOf(item)).join(' ');
			for (const node of [root, ...labelled.under(root)]) {
				if (!isHolder(node)) {
					if (typeof node === 'object' && labelled.childrenOf(node).length > 0) apart.push(`${name}: ${labelled.identityOf(node)} holds nodes and has no query`);
					continue;
				}
				holders++;
				const read = labelled.childrenOf(node);
				const walked = [...node.$query().$children];
				const listed = nodesOf(read);
				const placed = listed.toSorted((a, b) => placeOf(a).start - placeOf(b).start);
				const kind = labelled.kindOf(node);
				if (named(placed) !== named(listed)) listedApart.add(kind);
				const own = tokens.filter((token) => isIn(token, placeOf(node)) && isNamedIn((node as unknown as { readonly $type: number }).$type, token) && !listed.some((child) => isWithin(token, placeOf(child))));
				const structural = read.filter((item) => typeof item === 'object' || own.some((token) => token.kinds.includes(item)));
				const separate = LISTED_APART[grammar]?.includes(kind) === true;
				const found = separate ? [...nodesOf(walked), ...unitsOf(walked)] : walked;
				const written = separate ? [...placed, ...unitsOf(structural)] : structural;
				if (named(found) !== named(written)) apart.push(`${name}: ${labelled.identityOf(node)} walks ${named(walked)}, reads ${named(read)}, and tree-sitter's tree has ${named(structural)}`);
			}
		}
		expect(apart).toEqual([]);
		expect([...listedApart].toSorted()).toEqual(LISTED_APART[grammar] ?? []);
		expect(holders).toBeGreaterThan(100);
	}, 60_000);
});
