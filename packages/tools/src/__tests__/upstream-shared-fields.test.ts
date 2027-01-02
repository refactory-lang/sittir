import { describe, expect, it } from 'vitest';
import { allGrammars } from '@semmetree/codegen/grammars';
import { loadCorpusEntries, loadLanguageForGrammar, treeParser, upstreamLanguageOf, type TSNode } from '../validate/common.ts';

interface Held {
	readonly parent: TSNode;
	readonly field: string | null;
	readonly node: TSNode;
}

function* namedChildren(root: TSNode): Generator<Held> {
	const cursor = root.walk();
	const walk = function* (): Generator<Held> {
		const parent = cursor.currentNode;
		if (!cursor.gotoFirstChild()) return;
		do {
			if (cursor.currentNode.isNamed) yield { parent, field: cursor.currentFieldName, node: cursor.currentNode };
			yield* walk();
		} while (cursor.gotoNextSibling());
		cursor.gotoParent();
	};
	yield* walk();
	cursor.delete();
}

const DIVIDED: Readonly<Record<string, readonly string[]>> = { java: ['array_creation_expression.dimensions'] };

const placeOf = ({ node }: Held): string => `${node.startIndex}-${node.endIndex}`;

describe("nodes that upstream's parser holds under one field", () => {
	it.each(allGrammars())('stand under one field in %s, too, but for a field its grammar divides', async (grammar) => {
		using upstream = treeParser(await upstreamLanguageOf(grammar));
		using ours = treeParser(await loadLanguageForGrammar(grammar));
		const split = new Map<string, string>();
		for (const { name, source } of loadCorpusEntries(grammar)) {
			using theirTree = upstream.parse(source);
			using ourTree = ours.parse(source);
			if (theirTree.root.hasError || ourTree.root.hasError) continue;
			const fieldsAt = new Map([...Map.groupBy(namedChildren(ourTree.root), placeOf)].map(([place, held]) => [place, new Set(held.map(({ field }) => field))]));
			const shared = Map.groupBy([...namedChildren(theirTree.root)].filter(({ field }) => field !== null), ({ parent, field }) => `${parent.id} ${field}`);
			for (const held of shared.values()) {
				const fields = held.map((one) => fieldsAt.get(placeOf(one)));
				if (fields.some((at) => at === undefined)) continue;
				if (![...fields[0]!].some((field) => fields.every((at) => at!.has(field)))) split.set(`${held[0]!.parent.type}.${held[0]!.field}`, name);
			}
		}
		expect([...split.keys()].sort(), JSON.stringify(Object.fromEntries(split))).toEqual(DIVIDED[grammar] ?? []);
	});
});
