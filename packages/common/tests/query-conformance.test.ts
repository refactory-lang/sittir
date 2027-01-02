import { afterAll, describe, expect, it } from 'vitest';
import type { PortableCondition } from '@semmetree/model/portable-read-table';
import type { Cond, QueryPlan, SlotSubject, StepAnchor } from '@semmetree/types';
import rust from '@semmetree/rust';
import { createEngine } from '../src/create-engine.ts';
import { sourceTextOf } from '../src/node-data.ts';
import { routeReadOf } from '../src/record-view.ts';
import { nodeAddressOf, treeOf } from '../src/utils.ts';
import { hooks } from '../../rust/src/api.ts';
import { TSKindId } from '../../rust/src/types.ts';
import { Labelled, occurrences, type Occurrence } from './support/occurrences.ts';
import { conditionReads, readRowsOf } from './support/probed.ts';
import { slotSubjects } from './support/slot-subjects.ts';

type KindName = Extract<keyof typeof TSKindId, string>;
type Facet = { readonly $children: View; readonly $descendants: View };
type Texts = { eq(value: string | boolean): Cond; match(pattern: RegExp): Cond };
type Comparison = 'eq' | 'lt' | 'lte' | 'gt' | 'gte';
type Slot = Texts & { at(index: number): Texts; count(): Record<Comparison, (count: number) => Cond>; some(condition: (c: Record<string, Slot>) => unknown): Cond };
type View = Iterable<unknown> & {
	ofType(kind: number): View;
	where(condition: (c: Record<string, Slot>) => unknown): View;
	filter(keep: (node: { $text(): string }) => boolean): View;
	find(): unknown;
	at(index: number): unknown;
	some(test: () => boolean): boolean;
};

interface Fixture {
	readonly name: string;
	readonly source: string;
	readonly expected: readonly Occurrence[];
	readonly conditions: readonly Condition[];
}

/** A condition on the nodes of a kind: as a caller records it, as the plan it stands for, and the labels it selects. */
interface Condition {
	readonly name: string;
	readonly kind: KindName;
	readonly where: Parameters<View['where']>[0];
	readonly plan: QueryPlan;
	readonly selects: readonly string[];
}

const K = TSKindId as unknown as Record<string, number>;

type PortableStep = PortableCondition['via'][number];

const rows = readRowsOf('rust', hooks.querySlots);
const subject = slotSubjects(hooks.querySlots);
const slotOf = (kind: KindName, accessor: string): SlotSubject => subject(K[kind]!, accessor);

/** Whether a condition holds on a node in JavaScript, which reads rust's nodes through its portable rows. */
const reads = (node: unknown, condition: PortableCondition): boolean => conditionReads(rows, node as { readonly $type: number }, condition);
const onItself = (plan: QueryPlan): PortableCondition => ({ up: 0, via: [], plan });

const OUTER = 'statements[0].body.trailingExpression';

const CALLS: Fixture = {
	name: 'nested calls that repeat, keyword types, list wrappers and a comment between two items',
	source: 'fn f(a: u8, /* c */ b: u8) -> u8 { g(g(a), g(a)) }\n',
	expected: occurrences(`
statements[0] FunctionItem fn f(a: u8, /* c */ b: u8) -> u8 { g(g(a), g(a)) }
  name Identifier f
  parameters Parameters (a: u8, /* c */ b: u8)
    elements ParametersElements a: u8, /* c */ b: u8
      items[0] AttributedParameter a: u8
        content Parameter a: u8
          name Identifier a
          type U8Keyword u8
      items[1] AttributedParameter b: u8
        content Parameter b: u8
          name Identifier b
          type U8Keyword u8
  returnType U8Keyword u8
  body Block { g(g(a), g(a)) }
    trailingExpression CallExpression g(g(a), g(a))
      function Identifier g
      arguments Arguments (g(a), g(a))
        elements ArgumentsElements g(a), g(a)
          items[0] Argument g(a)
            expression CallExpression g(a)
              function Identifier g
              arguments Arguments (a)
                elements ArgumentsElements a
                  items[0] Argument a
                    expression Identifier a
          items[1] Argument g(a)
            expression CallExpression g(a)
              function Identifier g
              arguments Arguments (a)
                elements ArgumentsElements a
                  items[0] Argument a
                    expression Identifier a
`),
	conditions: [
		{
			name: 'a leaf by its text, at every depth',
			kind: 'CallExpression',
			where: (c) => c.function!.eq('g'),
			plan: { op: 'eq', ...slotOf('CallExpression', 'function'), text: 'g' },
			selects: [OUTER, `${OUTER}.arguments.elements.items[0].expression`, `${OUTER}.arguments.elements.items[1].expression`]
		},
		{
			name: 'a node by the whole text it spells',
			kind: 'Argument',
			where: (c) => c.expression!.match(/^g\(a\)$/),
			plan: { op: 'match', ...slotOf('Argument', 'expression'), pattern: '^g\\(a\\)$' },
			selects: [`${OUTER}.arguments.elements.items[0]`, `${OUTER}.arguments.elements.items[1]`]
		},
		{
			name: 'a unit by its text',
			kind: 'Parameter',
			where: (c) => c.type!.eq('u8'),
			plan: { op: 'eq', ...slotOf('Parameter', 'type'), text: 'u8' },
			selects: ['statements[0].parameters.elements.items[0].content', 'statements[0].parameters.elements.items[1].content']
		},
		{
			name: 'an item past a comment, by its name',
			kind: 'Parameter',
			where: (c) => c.name!.eq('b'),
			plan: { op: 'eq', ...slotOf('Parameter', 'name'), text: 'b' },
			selects: ['statements[0].parameters.elements.items[1].content']
		},
		{
			name: 'a keyword that is absent',
			kind: 'FunctionItem',
			where: (c) => c.async!.eq(true),
			plan: { op: 'present', ...slotOf('FunctionItem', 'async') },
			selects: []
		},
		{
			name: 'a keyword that is not there, asked as false',
			kind: 'FunctionItem',
			where: (c) => c.async!.eq(false),
			plan: { op: 'absent', ...slotOf('FunctionItem', 'async') },
			selects: ['statements[0]']
		}
	]
};

const ENVELOPE: Fixture = {
	name: 'an envelope whose content has the same text, and characters of two and four bytes',
	source: 'const É: &str = "é🎉"; fn h() { |foo| 1u8 }\n',
	expected: occurrences(`
statements[0] ConstItem const É: &str = "é🎉";
  name Identifier É
  type ReferenceType &str
    type StrKeyword str
  value StringLiteral "é🎉"
    stringOpen StringOpen "
    elements[0] StringContent é🎉
statements[1] FunctionItem fn h() { |foo| 1u8 }
  name Identifier h
  parameters Parameters ()
  body Block { |foo| 1u8 }
    trailingExpression ClosureExpressionExpr |foo| 1u8
      parameters ClosureParameters |foo|
        parameters ClosureParametersElements foo
          items[0] ClosureParameter foo
            content Identifier foo
      body IntegerLiteralDecimal 1u8
`),
	conditions: [
		{
			name: 'an envelope by its content',
			kind: 'ClosureParameter',
			where: (c) => c.content!.eq('foo'),
			plan: { op: 'eq', ...slotOf('ClosureParameter', 'content'), text: 'foo' },
			selects: ['statements[1].body.trailingExpression.parameters.parameters.items[0]']
		},
		{
			name: 'a token by a part of it that is no node',
			kind: 'IntegerLiteralDecimal',
			where: (c) => c.suffix!.eq('u8'),
			plan: { op: 'eq', ...slotOf('IntegerLiteralDecimal', 'suffix'), text: 'u8' },
			selects: ['statements[1].body.trailingExpression.body']
		},
		{
			name: 'a name past ASCII',
			kind: 'ConstItem',
			where: (c) => c.name!.eq('É'),
			plan: { op: 'eq', ...slotOf('ConstItem', 'name'), text: 'É' },
			selects: ['statements[0]']
		},
		{
			name: 'two characters of two and four bytes, as two',
			kind: 'StringLiteral',
			where: (c) => c.elements!.match(/^..$/),
			plan: { op: 'match', ...slotOf('StringLiteral', 'elements'), pattern: '^..$' },
			selects: ['statements[0].value']
		}
	]
};

const MUTABLE: Fixture = {
	name: 'a keyword that one node sets and its neighbour does not',
	source: 'fn k(mut n: u8, o: u8) {}\n',
	expected: occurrences(`
statements[0] FunctionItem fn k(mut n: u8, o: u8) {}
  name Identifier k
  parameters Parameters (mut n: u8, o: u8)
    elements ParametersElements mut n: u8, o: u8
      items[0] AttributedParameter mut n: u8
        content Parameter mut n: u8
          mutable MutableSpecifier mut
          name Identifier n
          type U8Keyword u8
      items[1] AttributedParameter o: u8
        content Parameter o: u8
          name Identifier o
          type U8Keyword u8
  body Block {}
`),
	conditions: [
		{
			name: 'a keyword that is set',
			kind: 'Parameter',
			where: (c) => c.mutable!.eq(true),
			plan: { op: 'present', ...slotOf('Parameter', 'mutable') },
			selects: ['statements[0].parameters.elements.items[0].content']
		},
		{
			name: 'a keyword that is not set',
			kind: 'Parameter',
			where: (c) => c.mutable!.eq(false),
			plan: { op: 'absent', ...slotOf('Parameter', 'mutable') },
			selects: ['statements[0].parameters.elements.items[1].content']
		}
	]
};

const FIXTURES: readonly Fixture[] = [CALLS, ENVELOPE, MUTABLE];

const labels = (expected: readonly Occurrence[]): readonly string[] => expected.map(({ label }) => label);

/** The occurrences one step below `holder`, or below the root when there is no holder. */
const childrenOf = (holder: string | undefined, expected: readonly Occurrence[]): readonly Occurrence[] => {
	const under = holder === undefined ? '' : `${holder}.`;
	return expected.filter(({ label }) => label.startsWith(under) && !label.slice(under.length).includes('.'));
};

/** What a node or unit spells: a unit, the text its grammar fixes for its kind. */
const spellingOf = (item: unknown): string | undefined => (typeof item === 'number' ? rows.table.fixedText[item] : sourceTextOf(item as object));

/** What the accessors reach at each expected label. */
const reachedAt = (labelled: Labelled, expected: readonly Occurrence[]): readonly Occurrence[] =>
	expected.map(({ label }) => {
		const item = labelled.at(label);
		return { label, kind: labelled.kindOf(item), spelling: spellingOf(item) ?? 'nothing' };
	});

const ANCHORED = 'fn n() {}\nfn o() { a; }\nfn p() { a; b; }\nfn q() { a; b; c; }\n';
const ANCHORS: readonly (readonly [StepAnchor | undefined, string | undefined, string])[] = [
	[undefined, 'a;', 'opq'],
	[undefined, 'b;', 'pq'],
	['first', 'a;', 'opq'],
	['first', 'b;', ''],
	['last', 'a;', 'o'],
	['last', 'b;', 'p'],
	['last', 'c;', 'q'],
	['only', undefined, 'o'],
	['only', 'a;', 'o'],
	['only', 'b;', ''],
	['rest', undefined, 'pq'],
	['rest', 'a;', ''],
	['rest', 'b;', 'pq'],
	['rest', 'c;', 'q']
];

const UNITS = 'type R = (u8, A);\ntype S = (A, u8);\ntype T = (u8, u16);\n';
const UNIT_ANCHORS: readonly (readonly [StepAnchor | undefined, KindName, string])[] = [
	[undefined, 'Identifier', 'RS'],
	[undefined, 'U8Keyword', 'RST'],
	['first', 'Identifier', 'S'],
	['first', 'U8Keyword', 'RT'],
	['last', 'Identifier', 'R'],
	['last', 'U8Keyword', 'S'],
	['only', 'Identifier', ''],
	['only', 'U8Keyword', ''],
	['rest', 'Identifier', 'R'],
	['rest', 'U8Keyword', 'S'],
	['rest', 'U16Keyword', 'T']
];

const TOKENS = "fn n() { 1u8 }\nfn b() { b'x' }\n";

const ACCEPTANCE = `fn consume(value: i32) {}

fn main() {
    let x = 1;
    let x = x + 1;
    {
        let x = x * 2;
        consume(x);
    }
    consume(x);
}
`;
const BLOCK = 'statements[1].body.statements';
const NESTED = `${BLOCK}[2].content.statements`;
const USES_OF_X = [
	`${BLOCK}[0].name`,
	`${BLOCK}[1].name`,
	`${BLOCK}[1].value.left`,
	`${NESTED}[0].name`,
	`${NESTED}[0].value.left`,
	`${NESTED}[1].content.expression.arguments.elements.items[0].expression`,
	`${BLOCK}[3].content.expression.arguments.elements.items[0].expression`
].map((label): Occurrence => ({ label, kind: 'Identifier', spelling: 'x' }));

describe.each(['arena', 'object'] as const)('what a query selects in %s storage', async (nodeStorage) => {
	const engine = await createEngine(rust, { nodeStorage });
	afterAll(() => engine.dispose());

	const read = (source: string) => {
		const root = engine.parse(source);
		const labelled = new Labelled({ kinds: engine.kinds as unknown as Record<string, number>, querySlots: hooks.querySlots, root });
		const facetOf = (node: unknown) => (node as { $query(): unknown }).$query() as Facet;
		return { root, labelled, facetOf, facet: facetOf(root) };
	};

	describe.each(FIXTURES)('$name', ({ source, expected, conditions }) => {
		const { root, facet, facetOf, labelled } = read(source);
		const all = labels(expected);

		it('each label reaches a value of its kind and spelling through the accessors', () => {
			expect(reachedAt(labelled, expected)).toEqual(expected);
		});

		it('the accessors reach every occurrence once, in the expected order', () => {
			expect(labelled.labelsOf(labelled.under(root), expected)).toEqual(all);
		});

		it('$descendants returns every occurrence once, in the expected order', () => {
			expect(labelled.labelsOf(facet.$descendants, expected)).toEqual(all);
		});

		it('$children returns what the root and each node hold, in the expected order, and nothing where they hold nothing', () => {
			for (const holder of [undefined, ...all]) {
				const node = holder === undefined ? root : labelled.at(holder);
				const held = childrenOf(holder, expected);
				const walked = typeof node === 'object' && '$query' in node ? labelled.labelsOf(facetOf(node).$children, held) : [];
				expect([holder, ...walked]).toEqual([holder, ...labels(held)]);
			}
		});

		it('ofType keeps the occurrences of one kind, in the expected order', () => {
			for (const kind of new Set(expected.map((occurrence) => occurrence.kind))) {
				const ofKind = expected.filter((occurrence) => occurrence.kind === kind);
				expect(labelled.labelsOf(facet.$descendants.ofType(K[kind]!), ofKind)).toEqual(labels(ofKind));
			}
		});

		describe.each(conditions)('where: $name', ({ kind, where, plan, selects }) => {
			const candidates = expected.filter((occurrence) => occurrence.kind === kind);

			it('the native walk selects the expected occurrences', () => {
				expect(labelled.labelsOf(facet.$descendants.ofType(K[kind]!).where(where), candidates)).toEqual(selects);
			});

			it('the native evaluator holds on exactly those, a node at a time', () => {
				const nodes = candidates.map(({ label }) => labelled.at(label) as object);
				const held = treeOf(root)!.query!.planHolds(nodes.map((node) => nodeAddressOf(node as never)!), plan, routeReadOf(root as object));
				expect(labels(candidates).filter((_, i) => held[i])).toEqual(selects);
			});

			it('the JavaScript evaluator holds on exactly those', () => {
				expect(labels(candidates).filter((label) => reads(labelled.at(label), onItself(plan)))).toEqual(selects);
			});
		});
	});

	/** The names of the holders that a step into one of their slots holds on: natively, and in JavaScript as a child step and as a condition's own step. */
	const reaching = (source: string, holders: Readonly<Record<string, string>>) => {
		const { root, labelled } = read(source);
		const held = Object.entries(holders).map(([name, label]) => [name, labelled.at(label) as object] as const);
		return (step: PortableStep, of: QueryPlan): Readonly<Record<'native' | 'child' | 'via', string>> => {
			const child: QueryPlan = { op: 'child', ...step, of };
			const native = treeOf(root)!.query!.planHolds(held.map(([, node]) => nodeAddressOf(node as never)!), child, routeReadOf(root as object));
			const named = (selects: (node: object, i: number) => boolean | undefined): string => held.flatMap(([name, node], i) => (selects(node, i) ? [name] : [])).join('');
			return {
				native: named((_, i) => native[i]),
				child: named((node) => reads(node, onItself(child))),
				via: named((node) => reads(node, { up: 0, via: [step], plan: of }))
			};
		};
	};
	const everywhere = (selects: string) => ({ native: selects, child: selects, via: selects });
	const stepInto = (slot: SlotSubject, anchor: StepAnchor | undefined): PortableStep => ({ ...slot, ...(anchor === undefined ? {} : { anchor }) });

	describe('a step into a list', () => {
		const inBlocks = reaching(ANCHORED, Object.fromEntries([...'nopq'].map((name, i) => [name, `statements[${i}].body`])));

		it.each(ANCHORS)('anchored %s, for %s, holds on %j of lists of no item to three', (anchor, text, selects) => {
			const of: QueryPlan = text === undefined ? { op: 'is', self: true, types: [K.ExpressionStatement!] } : { op: 'eq', ...slotOf('ExpressionStatement', 'content'), text };
			expect(inBlocks(stepInto(slotOf('Block', 'statements'), anchor), of)).toEqual(everywhere(selects));
		});

		const inTuples = reaching(UNITS, Object.fromEntries([...'RST'].map((name, i) => [name, `statements[${i}].value.elements`])));

		it.each(UNIT_ANCHORS)('anchored %s, for %s, holds on %j of lists of units and nodes, a unit taking a place as a node does', (anchor, kind, selects) => {
			expect(inTuples(stepInto(slotOf('TupleTypeElements', 'items'), anchor), { op: 'is', self: true, types: [K[kind]!] })).toEqual(everywhere(selects));
		});
	});

	describe('the item at a place, and how many a slot holds', () => {
		const { root, labelled, facet } = read(ANCHORED);
		const names = ['n', 'o', 'p', 'q'];
		const blocks = names.map((_, i) => labelled.at(`statements[${i}].body`) as object);
		const statements = slotOf('Block', 'statements');
		const selected = (holds: (node: object, i: number) => boolean | undefined): string => names.filter((_, i) => holds(blocks[i]!, i)).join('');
		const answers = (where: Parameters<View['where']>[0], plan: QueryPlan) => {
			const walked = new Set([...facet.$descendants.ofType(K.Block!).where(where)].map((node) => sourceTextOf(node as object)));
			const native = treeOf(root)!.query!.planHolds(blocks.map((node) => nodeAddressOf(node as never)!), plan, routeReadOf(root as object));
			return {
				walk: selected((node) => walked.has(sourceTextOf(node)!)),
				native: selected((_, i) => native[i]),
				javascript: selected((node) => reads(node, onItself(plan)))
			};
		};
		const all = (selects: string) => ({ walk: selects, native: selects, javascript: selects });

		it.each([
			[0, 'a;', 'opq'],
			[0, 'b;', ''],
			[1, 'b;', 'pq'],
			[2, 'c;', 'q'],
			[3, 'c;', ''],
			[-1, 'a;', 'o'],
			[-1, 'c;', 'q'],
			[-2, 'b;', 'q'],
			[-3, 'a;', 'q'],
			[-4, 'a;', '']
		] as const)('at(%i) with the text %s holds on %j of blocks of no statement to three', (at, text, selects) => {
			expect(answers((c) => c.statements!.at(at).eq(text), { op: 'eq', at, ...statements, text })).toEqual(all(selects));
			expect(answers((c) => c.statements!.at(at).match(new RegExp(`^${text}$`)), { op: 'match', at, ...statements, pattern: `^${text}$` })).toEqual(all(selects));
		});

		it.each([
			['eq', 0, 'n', { min: 0, below: 1 }],
			['eq', 2, 'p', { min: 2, below: 3 }],
			['lt', 0, '', { min: 0, below: 0 }],
			['lt', 2, 'no', { min: 0, below: 2 }],
			['lte', 2, 'nop', { min: 0, below: 3 }],
			['gt', 0, 'opq', { min: 1 }],
			['gt', 2, 'q', { min: 3 }],
			['gte', 0, 'nopq', { min: 0 }],
			['gte', 2, 'pq', { min: 2 }]
		] as const)('count().%s(%i) holds on %j of them', (comparison, count, selects, bounds) => {
			expect(answers((c) => c.statements!.count()[comparison](count), { op: 'count', ...bounds, ...statements })).toEqual(all(selects));
		});

		it('fails on a slot the node does not have, and its negation holds', () => {
			const elsewhere = slotOf('TupleTypeElements', 'items');
			const tests: readonly QueryPlan[] = [
				{ op: 'eq', at: 0, ...elsewhere, text: 'a;' },
				{ op: 'eq', at: -1, ...elsewhere, text: 'a;' },
				{ op: 'count', min: 0, below: 1, ...elsewhere },
				{ op: 'count', min: 0, below: 9, ...elsewhere },
				{ op: 'count', min: 0, ...elsewhere }
			];
			const held = (plan: QueryPlan) => [treeOf(root)!.query!.planHolds([nodeAddressOf(blocks[1] as never)!], plan, routeReadOf(root as object))[0], reads(blocks[1], onItself(plan))];
			for (const plan of tests) {
				expect(held(plan), JSON.stringify(plan)).toEqual([false, false]);
				expect(held({ op: 'not', of: plan }), JSON.stringify(plan)).toEqual([true, true]);
			}
		});

		it('counts a keyword that is there as one, and one that is not as none', () => {
			const { root: functions, labelled: functionLabels, facet: walk } = read('async fn s() {}\nfn t() {}\n');
			const nodes = [0, 1].map((i) => functionLabels.at(`statements[${i}]`) as object);
			const named = (count: number) => [...walk.$descendants.ofType(K.FunctionItem!).where((c) => c.async!.count().eq(count))].map((node) => nodes.findIndex((held) => sourceTextOf(held) === sourceTextOf(node as object)));
			expect([named(0), named(1)]).toEqual([[1], [0]]);
			const one: QueryPlan = { op: 'count', min: 1, below: 2, ...slotOf('FunctionItem', 'async') };
			expect(treeOf(functions)!.query!.planHolds(nodes.map((node) => nodeAddressOf(node as never)!), one, routeReadOf(functions as object))).toEqual([true, false]);
			expect(nodes.map((node) => reads(node, onItself(one)))).toEqual([true, false]);
		});

		it('refuses a place that is not whole and a count that is not a whole number from 0, before the walk', () => {
			const blocksWhere = (where: Parameters<View['where']>[0]) => () => facet.$descendants.ofType(K.Block!).where(where);
			for (const place of [0.5, Number.NaN, Number.POSITIVE_INFINITY, '0', undefined]) expect(blocksWhere((c) => c.statements!.at(place as number).eq('a;')), String(place)).toThrow(/at takes a whole number/);
			for (const comparison of ['eq', 'lt', 'lte', 'gt', 'gte'] as const)
				for (const count of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '2', undefined])
					expect(blocksWhere((c) => c.statements!.count()[comparison](count as number)), `${comparison} ${String(count)}`).toThrow(/takes a whole number from 0/);
			expect(blocksWhere((c) => c.statements!.at(0).eq(1 as never))).toThrow(/takes the text to compare/);
			expect(() => facet.$descendants.where((c) => c.statements!.at(0.5).eq('a;')), 'where the kinds are not known yet').toThrow(/at takes a whole number/);
		});
	});

	describe('a test that a condition makes', () => {
		const { facet: functions } = read('async fn s() {}\nfn t() {}\nasync fn t() {}\nfn u() {}\n');
		const { facet: nested } = read('fn a() { async fn t() {} }\nfn b() { fn t() {} }\n');
		type Condition = Parameters<View['where']>[0];
		type Tests = Parameters<Condition>[0];
		const found = (where: Condition) => [...functions.$descendants.ofType(K.FunctionItem!).where(where)].map((node) => sourceTextOf(node as object));
		const holding = (some: Condition) => [...nested.$descendants.ofType(K.Block!).where((block) => block.statements!.some(some))].map((node) => sourceTextOf(node as object));
		const isT = (c: Tests) => c.name!.eq('t');
		const isAsync = (c: Tests) => c.async!.eq(true);
		const DROPPED = /a test this condition makes isn't part of what it returns.*\.and\(\), \.or\(\) and \.not\(\).*in the branch that returns it/;

		it.each<readonly [string, Condition]>([
			['a && b', (c) => isT(c) && isAsync(c)],
			['a ? b : c', (c) => (isT(c) ? isAsync(c) : c.name!.eq('s'))],
			['one it only makes', (c) => (isT(c), isAsync(c))],
			['one it joins and then leaves', (c) => (isT(c).and(isAsync(c)), isT(c))],
			['one it turns round and then leaves', (c) => (isT(c).not(), isAsync(c))],
			['two made first, one of them picked by a flag', (c) => [isT(c), isAsync(c)][0]!]
		])('is refused when it is not in what the condition returns: %s', (_, where) => {
			expect(() => found(where)).toThrow(DROPPED);
			expect(() => functions.$descendants.where(where), 'where the kinds are not known yet').toThrow(DROPPED);
			expect(() => holding(where), 'inside some').toThrow(DROPPED);
		});

		it('counts when it is made in the branch that returns it, or joined more than once', () => {
			const either = (flag: boolean) => found((c) => (flag ? isT(c) : isAsync(c)));
			expect([either(true), either(false)]).toEqual([['fn t() {}', 'async fn t() {}'], ['async fn s() {}', 'async fn t() {}']]);
			const twice: Condition = (c) => {
				const t = isT(c);
				return t.and(isAsync(c)).or(t.not().and(isAsync(c).not()));
			};
			expect(found(twice)).toEqual(['async fn t() {}', 'fn u() {}']);
			expect(holding((c) => isT(c).and(isAsync(c)))).toEqual(['{ async fn t() {} }']);
		});

		it('is alone in a || b, which never makes b', () => {
			expect(found((c) => isT(c) || isAsync(c))).toEqual(found(isT));
		});

		it('is told apart from those of a condition made inside', () => {
			const inside = (inner: Condition): Condition => (c) => {
				const t = isT(c);
				found(inner);
				return t;
			};
			expect(found(inside(isAsync))).toEqual(found(isT));
			expect(() => found(inside((c) => isT(c) && isAsync(c)))).toThrow(DROPPED);
		});

		it('is forgotten when its condition throws', () => {
			const throwing: Condition = (c) => {
				isT(c);
				throw new Error('the condition threw');
			};
			expect(() => found(throwing)).toThrow('the condition threw');
			expect(found(isAsync)).toEqual(['async fn s() {}', 'async fn t() {}']);
			expect(
				found((c) => {
					const t = isT(c);
					expect(() => found(throwing)).toThrow('the condition threw');
					return t;
				})
			).toEqual(found(isT));
		});

		it('is never made in a view that can hold no kind', () => {
			expect([...functions.$descendants.ofType(K.FunctionItem!).ofType(K.Block!).where((c) => isT(c) && isAsync(c))]).toEqual([]);
		});

		it('does not change what is said of a condition that returns none', () => {
			expect(() => found((c) => void isT(c))).toThrow(/where takes a callback returning a recorded condition/);
		});
	});

	describe('a slot whose getter reads through the nodes that wrap its value', () => {
		const inside = (holder: SlotSubject, of: QueryPlan): QueryPlan => ({ op: 'child', ...holder, of });
		const orNone = (holder: SlotSubject, of: QueryPlan): QueryPlan => ({ op: 'or', of: [{ op: 'absent', ...holder }, inside(holder, of)] });
		const over = (source: string, kind: KindName) => {
			const { root, facet } = read(source);
			const nodes = [...facet.$descendants.ofType(K[kind]!)] as object[];
			return (where: Parameters<View['where']>[0], plan: QueryPlan) => {
				const walked = new Set([...facet.$descendants.ofType(K[kind]!).where(where)].map((node) => sourceTextOf(node as object)));
				const native = treeOf(root)!.query!.planHolds(nodes.map((node) => nodeAddressOf(node as never)!), plan, routeReadOf(root as object));
				const held = (holds: (node: object, i: number) => boolean | undefined) => nodes.filter(holds).map((node) => sourceTextOf(node));
				return { walk: held((node) => walked.has(sourceTextOf(node)!)), native: held((_, i) => native[i]), javascript: held((node) => reads(node, onItself(plan))) };
			};
		};
		const all = (selects: readonly string[]) => ({ walk: selects, native: selects, javascript: selects });

		describe('a list inside two of them', () => {
			const calls = over('fn f() { g(); g(a); g(a, b); }\n', 'CallExpression');
			const [args, list, items] = [slotOf('CallExpression', 'arguments'), slotOf('Arguments', 'elements'), slotOf('ArgumentsElements', 'items')];
			const each = (of: QueryPlan) => inside(args, inside(list, of));

			it('compares the items, not the list with its delimiters', () => {
				expect(calls((c) => c.arguments!.eq('b'), each({ op: 'eq', ...items, text: 'b' }))).toEqual(all(['g(a, b)']));
				expect(calls((c) => c.arguments!.match(/^a$/), each({ op: 'match', ...items, pattern: '^a$' }))).toEqual(all(['g(a)', 'g(a, b)']));
				expect(calls((c) => c.arguments!.eq('(a, b)'), each({ op: 'eq', ...items, text: '(a, b)' }))).toEqual(all([]));
			});

			it.each([
				[0, 'a', ['g(a)', 'g(a, b)']],
				[1, 'b', ['g(a, b)']],
				[-1, 'a', ['g(a)']],
				[2, 'b', []]
			] as const)('at(%i) with the text %s is the item at that place', (at, text, selects) => {
				expect(calls((c) => c.arguments!.at(at).eq(text), each({ op: 'eq', at, ...items, text }))).toEqual(all(selects));
			});

			it.each([
				['eq', 0, { min: 0, below: 1 }, ['g()']],
				['eq', 2, { min: 2, below: 3 }, ['g(a, b)']],
				['lt', 2, { min: 0, below: 2 }, ['g()', 'g(a)']],
				['gt', 0, { min: 1 }, ['g(a)', 'g(a, b)']],
				['gte', 0, { min: 0 }, ['g()', 'g(a)', 'g(a, b)']]
			] as const)('count().%s(%i) counts the items, and a list that is missing as none', (comparison, count, bounds, selects) => {
				const step = bounds.min === 0 ? orNone : inside;
				expect(calls((c) => c.arguments!.count()[comparison](count), step(args, step(list, { op: 'count', ...bounds, ...items })))).toEqual(all(selects));
			});

			it('no number is under 0, a missing list included', () => {
				expect(calls((c) => c.arguments!.count().lt(0), each({ op: 'count', min: 0, below: 0, ...items }))).toEqual(all([]));
			});
		});

		it('holds nothing where the outermost of them is missing', () => {
			const [s, t] = ['fn s<T>() {}', 'fn t() {}'];
			const functions = over(`${s}\n${t}\n`, 'FunctionItem');
			const [parameters, list, items] = [slotOf('FunctionItem', 'typeParameters'), slotOf('TypeParameters', 'elements'), slotOf('TypeParametersElements', 'items')];
			expect(functions((c) => c.typeParameters!.count().eq(0), orNone(parameters, orNone(list, { op: 'count', min: 0, below: 1, ...items })))).toEqual(all([t]));
			expect(functions((c) => c.typeParameters!.eq('T'), inside(parameters, inside(list, { op: 'eq', ...items, text: 'T' })))).toEqual(all([s]));
		});

		it('takes places and counts from the list when each of its items is wrapped', () => {
			const [x, y] = ['#[a] #[b] x: u8', 'y: u8'];
			const fields = over(`struct S { ${x}, ${y} }\n`, 'AttributedFieldDeclaration');
			const [items, attribute] = [slotOf('AttributedFieldDeclaration', 'attributeItems'), slotOf('AttributeItem', 'attribute')];
			expect(fields((c) => c.attributeItems!.at(1).eq('b'), inside({ at: 1, ...items } as SlotSubject, { op: 'eq', ...attribute, text: 'b' }))).toEqual(all([x]));
			expect(fields((c) => c.attributeItems!.at(0).eq('b'), inside({ at: 0, ...items } as SlotSubject, { op: 'eq', ...attribute, text: 'b' }))).toEqual(all([]));
			expect(fields((c) => c.attributeItems!.count().eq(2), { op: 'count', min: 2, below: 3, ...items })).toEqual(all([x]));
			expect(fields((c) => c.attributeItems!.count().eq(0), { op: 'count', min: 0, below: 1, ...items })).toEqual(all([y]));
		});

		it('asks a modifier of what is inside', () => {
			const { facet } = read('mod m { static X: u8 = 0; }\nmod n { fn f() {} }\nmod o {}\n');
			const found = facet.$descendants.ofType(K.ModItemInline!).where((c) => (c.body as unknown as { is(flag: string): unknown }).is('static'));
			expect([...found].map((node) => sourceTextOf(node as object))).toEqual(['mod m { static X: u8 = 0; }']);
		});
	});

	describe('a count of at least none', () => {
		const { root, labelled } = read('type T = (u8, A);\nfn f() {}\n');
		const nodes = ['statements[0].value.elements', 'statements[1].body'].map((label) => labelled.at(label) as object);
		const listed: QueryPlan = { op: 'count', ...slotOf('TupleTypeElements', 'items'), min: 0 };
		const empty: QueryPlan = { op: 'count', ...slotOf('Block', 'statements'), min: 0 };

		it.each([
			['a slot that holds two items', listed, [true, false]],
			['a slot that holds none', empty, [false, true]],
			['a slot of either node', { op: 'or', of: [listed, empty] }, [true, true]],
			['a slot the node does not have, negated', { op: 'not', of: listed }, [false, true]]
		] satisfies [string, QueryPlan, boolean[]][])('holds on the node that has the slot alone, for %s', (_, plan, expected) => {
			expect(nodes.map((node) => treeOf(root)!.query!.planHolds([nodeAddressOf(node as never)!], plan, routeReadOf(node))[0])).toEqual(expected);
			expect(nodes.map((node) => reads(node, onItself(plan)))).toEqual(expected);
		});
	});

	describe('a step into a token', () => {
		const inTokens = reaching(TOKENS, { n: 'statements[0].body.trailingExpression', b: 'statements[1].body.trailingExpression' });
		const parts: SlotSubject = { slots: { ...slotOf('IntegerLiteralDecimal', 'suffix').slots, ...slotOf('CharLiteralPlain', 'byte').slots } };

		it.each([
			['what always holds', { op: 'and', of: [] }],
			['what is no identifier', { op: 'not', of: { op: 'is', self: true, types: [K.Identifier!] } }]
		] satisfies [string, QueryPlan][])('finds no child there, for %s: a part of a token is no node and no unit', (_, of) => {
			expect(inTokens(parts, of)).toMatchObject({ native: '', child: '' });
		});

		it('leaves the part to a plan on the token itself', () => {
			const { labelled } = read(TOKENS);
			const present: QueryPlan = { op: 'present', ...parts };
			expect(['statements[0]', 'statements[1]'].map((holder) => reads(labelled.at(`${holder}.body.trailingExpression`), onItself(present)))).toEqual([true, true]);
		});
	});

	describe('the uses of one name', () => {
		const { facet, labelled } = read(ACCEPTANCE);
		const uses = () => facet.$descendants.ofType(engine.kinds.Identifier).filter((id) => id.$text() === 'x');

		it('are the seven expected, the three declarations among them, in order', () => {
			expect(labelled.labelsOf(uses(), USES_OF_X)).toEqual(labels(USES_OF_X));
			expect(USES_OF_X.filter(({ label }) => label.endsWith('.name'))).toHaveLength(3);
		});

		it('start with the first declaration and end with the argument of the last call', () => {
			expect(labelled.labelsOf([uses().find(), uses().at(-1)], USES_OF_X)).toEqual([USES_OF_X[0]!.label, USES_OF_X[6]!.label]);
		});

		it('are seven, and some', () => {
			expect([...uses()]).toHaveLength(7);
			expect(uses().some(() => true)).toBe(true);
		});
	});

	describe('the comparison itself', () => {
		const { facet, labelled } = read(CALLS.source);
		const expected = CALLS.expected.filter(({ kind }) => kind === 'Identifier');
		const found = [...facet.$descendants.ofType(engine.kinds.Identifier)];
		const compared = (items: readonly unknown[]) => labelled.labelsOf(items, expected);

		it('passes on what the walk returned', () => expect(compared(found)).toEqual(labels(expected)));

		it('tells two swapped results of one text and as many', () => {
			const swapped = [...found];
			[swapped[5], swapped[7]] = [swapped[7], swapped[5]];
			expect([5, 7].map((i) => spellingOf(found[i]))).toEqual(['a', 'a']);
			expect(compared(swapped)).not.toEqual(labels(expected));
			expect(compared(swapped)).toHaveLength(expected.length);
		});

		it('tells a missing repeat and one returned twice', () => {
			expect(compared(found.filter((_, i) => i !== 7))).not.toEqual(labels(expected));
			expect(compared([...found, found[7]])).toContain(`unexpected ${labelled.identityOf(found[7])}`);
		});

		it('tells a node that spells something else', () => {
			const respelled = read(CALLS.source.replace('g(g(a), g(a))', 'g(g(z), g(a))'));
			expect(reachedAt(labelled, expected)).toEqual(expected);
			expect(reachedAt(respelled.labelled, expected)).not.toEqual(expected);
		});
	});
});
