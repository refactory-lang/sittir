// A hole in a list is an item of its slot, as the slot's getter gives it: a
// query's condition counts it, the places after it come after it, and it has
// no text and is no node, so no test of an item holds on it.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import type { GrammarName } from '@semmetree/model/grammars';
import type { QueryPlan } from '@semmetree/types';
import { routeReadOf } from '../../common/src/record-view.ts';
import { nodeAddressOf, treeOf } from '../../common/src/utils.ts';
import { conditionReads, readRowsOf } from '../../common/tests/support/probed.ts';
import { slotSubjects } from '../../common/tests/support/slot-subjects.ts';
import { hooks } from '../../typescript/src/api.ts';
import { languageByName } from '../src/languages.ts';

type Item = { readonly $text: unknown };
type Test = { eq(value: number | string): Condition };
type Condition = { not(): Condition };
type Slot = Test & { at(index: number): Test & { match(pattern: RegExp): Condition }; count(): Test; some(condition?: (item: Record<string, unknown>) => unknown): Condition };
type Views = { ofType(kind: number): { where(condition: (node: Record<string, Slot>) => Condition): { find(): unknown } } };

const LISTS: readonly (readonly [grammar: GrammarName, kind: string, slot: string, source: string, items: readonly (string | null)[]])[] = [
	['typescript', 'Array', 'elements', '[a, , b]\n', ['a', null, 'b']],
	['typescript', 'Array', 'elements', '[, a]\n', [null, 'a']],
	['typescript', 'Array', 'elements', '[a, b]\n', ['a', 'b']],
	['typescript', 'Array', 'elements', '[]\n', []],
	['typescript', 'Array', 'elements', '[,]\n', [null, null]],
	['csharp', 'ArrayRankSpecifier', 'lengths', 'byte[,] x;\n', [null, null]],
	['csharp', 'ArrayRankSpecifier', 'lengths', 'var x = new byte[1, 2];\n', ['1', '2']],
	['csharp', 'ArrayType', 'rank', 'byte[,] x;\n', [null, null]],
	['regex', 'Alternation', 'terms', 'a||b', ['a', null, 'b']],
	['regex', 'Alternation', 'terms', '|b', [null, 'b']]
];

describe.each(['arena', 'object'] as const)('a hole in a list is an item, in %s storage', async (nodeStorage) => {
	const languages = [...new Set(LISTS.map(([grammar]) => grammar))];
	const engines = new Map(
		await Promise.all(languages.map(async (grammar) => [grammar, await sharedEngine(async () => createEngine(await languageByName(grammar), { nodeStorage }))] as const))
	);

	it.each(LISTS)('%s %s.%s of %j', (grammar, kind, slot, source, items) => {
		const engine = engines.get(grammar)!;
		const root = engine.parse(source) as unknown as { $query(): { readonly $descendants: Views } };
		const lists = root.$query().$descendants.ofType((engine.kinds as Record<string, number>)[kind]!);
		const holds = (condition: (list: Slot) => Condition): boolean => lists.where((node) => condition(node[slot]!)).find() !== undefined;
		const textOf = (item: unknown): string | null => (item === null ? null : engine.render(item as never).toString().trim());

		const [node] = lists as unknown as Iterable<Record<string, () => unknown>>;
		expect(([node![slot]!()].flat() as (Item | null)[]).map(textOf), 'what the getter gives').toEqual(items);

		const counts = Array.from({ length: items.length + 2 }, (_, count) => count);
		expect(counts.filter((count) => holds((list) => list.count().eq(count)))).toEqual([items.length]);
		expect(holds((list) => list.some())).toBe(items.length > 0);
		for (const [at, text] of items.entries()) {
			for (const place of [at, at - items.length]) {
				expect(holds((list) => list.at(place).match(/^/)), `a text at ${place}`).toBe(text !== null);
				if (text !== null) expect(holds((list) => list.at(place).eq(text)), `${text} at ${place}`).toBe(true);
			}
		}
	});

	it('Rust and JavaScript give one answer to every test of a list with a hole', () => {
		const { parse, kinds } = engines.get('typescript')! as unknown as { parse(source: string): unknown; readonly kinds: Record<string, number> };
		const ofSource = (source: string): { readonly $type: number } => {
			const [node] = (parse(source) as { $query(): { readonly $descendants: Views } }).$query().$descendants.ofType(kinds.Array!) as unknown as Iterable<{ readonly $type: number }>;
			return node!;
		};
		const elements = slotSubjects(hooks.querySlots)(kinds.Array!, 'elements');
		const rows = readRowsOf('typescript', hooks.querySlots);
		const holds = (node: { readonly $type: number }, plan: QueryPlan) => ({
			rust: treeOf(node)!.query!.planHolds([nodeAddressOf(node as never)!], plan, routeReadOf(node))[0],
			javascript: conditionReads(rows, node, { up: 0, via: [], plan })
		});
		const [middle, ends, starts] = [ofSource('[a, , b]\n'), ofSource('[,]\n'), ofSource('[, a]\n')];
		const isIdentifier: QueryPlan = { op: 'is', self: true, types: [kinds.Identifier!] };
		const child = (more: object, of: QueryPlan = isIdentifier): QueryPlan => ({ op: 'child', ...elements, ...more, of });
		const expected: readonly (readonly [node: { readonly $type: number }, plan: QueryPlan, holds: boolean])[] = [
			[middle, { op: 'count', min: 3, below: 4, ...elements }, true],
			[middle, { op: 'count', min: 2, below: 3, ...elements }, false],
			[middle, { op: 'eq', at: 2, ...elements, text: 'b' }, true],
			[middle, { op: 'eq', at: 1, ...elements, text: 'b' }, false],
			[middle, { op: 'eq', at: 1, ...elements, text: '' }, false],
			[middle, child({ at: 0 }), true],
			[middle, child({ at: 1 }), false],
			[middle, child({ at: 1 }, { op: 'not', of: isIdentifier }), false],
			[middle, child({ at: -1 }), true],
			[ends, child({ anchor: 'first' }), false],
			[starts, child({ anchor: 'first' }), true],
			[starts, child({ anchor: 'only' }), true],
			[starts, child({ at: 0 }), false],
			[ends, { op: 'present', ...elements }, true],
			[ends, { op: 'absent', ...elements }, false],
			[ends, { op: 'is', ...elements, types: [kinds.Identifier!] }, false]
		];
		for (const [node, plan, answer] of expected) expect(holds(node, plan), JSON.stringify(plan)).toEqual({ rust: answer, javascript: answer });
	});
});
