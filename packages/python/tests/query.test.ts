import { describe, expect, it } from 'vitest';
import { holds } from '../../codegen/src/bindings/plan-holds.ts';
import { identityOf } from '../../common/tests/support/occurrences.ts';
import { conditionReads, readRowsOf } from '../../common/tests/support/probed.ts';
import { slotSubjects } from '../../common/tests/support/slot-subjects.ts';
import python from '../src/index.ts';
import { hooks } from '../src/api.ts';
import { createEngine } from '@sittir/common';
import { nodeAddressOf, treeOf } from '@sittir/common/utils';
import { routeReadOf } from '../../common/src/record-view.ts';
import type { QueryPlan } from '@sittir/types';

const py = await createEngine(python);
const K = py.kinds;

const SOURCE = [
	'def a(x):',
	'    def _b():',
	'        pass',
	'    return x',
	'class C:',
	'    def __init__(self):',
	'        pass',
	'    def _d(self, y):',
	'        return y',
	'def e():',
	'    pass',
	''
].join('\n');

type Spanned = { readonly $type: number; readonly $_layout: { readonly at: { readonly $span: { readonly start: number; readonly end: number } } } };

const spanOf = (node: unknown) => (node as Spanned).$_layout.at.$span;
const textOf = (source: string, node: unknown): string => {
	const span = spanOf(node);
	return source.slice(span.start, span.end);
};
const firstLine = (source: string, node: unknown): string => textOf(source, node).split('\n')[0]!;
const occurrence = (node: unknown): string => identityOf(node);

const root = py.parse(SOURCE);
const descendants = () => root.$query().$descendants;

describe('the query facet of a parsed node', () => {
	it('reads each slot as a lazy view with the items the accessor returns', () => {
		const fn = descendants().ofType(K.FunctionDefinition).find()!;
		for (const slot of ['name', 'parameters', 'body'] as const) {
			const read: unknown = fn[slot]();
			const walked = [...(fn.$query()[slot] as Iterable<unknown>)];
			const view = Array.isArray(read) && walked.length === 1 && typeof walked[0] === 'object' && Symbol.iterator in (walked[0] as object) ? [...(walked[0] as Iterable<unknown>)] : walked;
			expect(view.map(occurrence)).toEqual(
				(Array.isArray(read) ? read : read === undefined ? [] : [read]).map(occurrence)
			);
		}
		expect(root.statements().map(occurrence)).toEqual([...root.$query().statements].map(occurrence));
	});

	it('is what engine.query returns for the node', () => {
		expect(Object.keys(py.query(root))).toEqual(Object.keys(root.$query()));
		expect([...py.query(root).$children].map(occurrence)).toEqual([...root.$query().$children].map(occurrence));
	});

	it('resolves as itself when an async function returns it: then reads as undefined', async () => {
		const facet = root.$query();
		expect((facet as unknown as Record<string, unknown>).then).toBeUndefined();
		const resolved = await (async () => root.$query())();
		expect(Object.keys(resolved)).toEqual(Object.keys(facet));
	});

	it('names its slots and the two traversals, and refuses any other name', () => {
		const facet = root.$query();
		expect(Object.keys(facet)).toEqual(['$children', '$descendants', 'statements']);
		expect('statements' in facet).toBe(true);
		expect(() => (facet as unknown as Record<string, unknown>).nmae).toThrow(/has no slot 'nmae'/);
		expect((facet as unknown as Record<symbol, unknown>)[Symbol.iterator]).toBeUndefined();
		expect(() => {
			(facet as unknown as Record<string, unknown>).statements = 1;
		}).toThrow(/read-only/);
	});
});

describe('traversal', () => {
	it('walks the structural descendants in pre-order', () => {
		expect(
			Array.from(
				descendants()
					.ofType(K.FunctionDefinition)
					.map((fn) => firstLine(SOURCE, fn))
			)
		).toEqual(['def a(x):', 'def _b():', 'def e():']);
		expect(Array.from(descendants().ofType(K.MethodDeclaration).map((fn) => firstLine(SOURCE, fn)))).toEqual(['def _d(self, y):']);
		expect(Array.from(descendants().ofType(K.ConstructorDeclaration).map((fn) => firstLine(SOURCE, fn)))).toEqual(['def __init__(self):']);
	});

	it('takes the direct structural children in source order', () => {
		expect([...root.$query().$children].map((child) => firstLine(SOURCE, child))).toEqual([
			'def a(x):',
			'class C:',
			'def e():'
		]);
		const last = root.statements()[2]!;
		if (!py.is.functionDefinition(last)) throw new Error('expected a definition');
		expect([...last.body().$query().$children].map((child) => firstLine(SOURCE, child))).toEqual(['pass']);
	});

	it('never yields a comment', () => {
		const source = '# lead\ndef f():\n    # inside\n    pass\n';
		const kinds = [...py.parse(source).$query().$descendants].map((node) => (typeof node === 'number' ? node : node.$type));
		expect(kinds).not.toContain(K.Comment);
		expect(kinds).toContain(K.FunctionDefinition);
	});

	it('hydrates each node to the kind it reported', () => {
		expect(
			descendants()
				.ofType(K.Identifier)
				.every((node) => node.$type === K.Identifier)
		).toBe(true);
		expect(
			descendants()
				.ofType(K.Identifier)
				.some(() => true)
		).toBe(true);
	});

	it('pulls batches that grow four times at each call, and only as many as a terminal needs', () => {
		const { root: data, tree } = py.diagnostics.parseAndRead(SOURCE.repeat(40));
		const limits: number[] = [];
		const query = (tree as { query?: { descendants(step: { limit: number }): unknown } }).query!;
		const walk = query.descendants;
		query.descendants = (step) => {
			limits.push(step.limit);
			return walk(step);
		};
		const wrapped = hooks.wrap(data, tree);
		expect(firstLine(SOURCE, wrapped.$query().$descendants.ofType(K.FunctionDefinition).find())).toBe('def a(x):');
		expect(limits).toEqual([1]);
		limits.length = 0;
		const all = [...wrapped.$query().$descendants];
		expect(limits.slice(0, 6)).toEqual([1, 4, 16, 64, 256, 1024]);
		const nodes = all.filter((item) => typeof item === 'object');
		expect(all.filter((item) => typeof item !== 'object').every((item) => typeof item === 'number')).toBe(true);
		expect(new Set(nodes.map(occurrence)).size).toBe(nodes.length);
	});

	it('sends the kind filter and a where condition into the native walk', () => {
		const { root: data, tree } = py.diagnostics.parseAndRead(SOURCE);
		const steps: { kinds?: readonly number[]; plan?: unknown }[] = [];
		const query = (tree as { query?: { descendants(step: { kinds?: readonly number[]; plan?: unknown }): unknown } })
			.query!;
		const walk = query.descendants;
		query.descendants = (step) => {
			steps.push(step);
			return walk(step);
		};
		const found = [
			...hooks
				.wrap(data, tree)
				.$query()
				.$descendants.ofType(K.FunctionDefinition)
				.where((c) => c.name.eq('e'))
		];
		expect(found.map((fn) => firstLine(SOURCE, fn))).toEqual(['def e():']);
		expect(steps.every((step) => step.kinds?.[0] === K.FunctionDefinition && step.plan !== undefined)).toBe(true);
	});
});

type NameRecorder = { readonly name: { eq(text: string): never; match(pattern: RegExp): never } };
type Combinable = { and(other: unknown): never; not(): never };

const slotOf = slotSubjects(hooks.querySlots);

describe('where', () => {
	const NAME = slotOf(K.FunctionDefinition, 'name');
	const cases: readonly (readonly [string, (c: NameRecorder) => never, QueryPlan])[] = [
		['name eq a', (c) => c.name.eq('a'), { op: 'eq', ...NAME, text: 'a' }],
		['name match ^_', (c) => c.name.match(/^_/), { op: 'match', ...NAME, pattern: '^_' }],
		[
			'name match ^_ and not ^__',
			(c) => (c.name.match(/^_/) as Combinable).and((c.name.match(/^__/) as Combinable).not()),
			{
				op: 'and',
				of: [
					{ op: 'match', ...NAME, pattern: '^_' },
					{ op: 'not', of: { op: 'match', ...NAME, pattern: '^__' } }
				]
			}
		]
	];

	for (const [label, condition, plan] of cases) {
		it(`selects natively what the JavaScript reference selects: ${label}`, () => {
			const defs = descendants().ofType(K.FunctionDefinition);
			const native = [...defs.where(condition as never)].map(occurrence);
			const reference = Array.from(defs.filter((fn) => holds(plan, { texts: () => [textOf(SOURCE, fn.name())] }))).map(occurrence);
			expect(native).toEqual(reference);
			expect(native.length).toBeGreaterThan(0);
		});
	}

	it.each(['arena', 'object'] as const)('counts a keyword as often as it is written, natively and in the JavaScript evaluator, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(python, { nodeStorage });
		const [prefix] = engine.parse('from ..a import b\n').$query().$descendants.ofType(engine.kinds.ImportPrefix);
		const dots = slotOf(K.ImportPrefix, 'dots');
		const isDot: QueryPlan = { op: 'is', self: true, types: [K.Dot] };
		const plans: readonly (readonly [QueryPlan, boolean])[] = [
			[{ op: 'present', ...dots }, true],
			[{ op: 'count', ...dots, min: 2 }, true],
			[{ op: 'count', ...dots, min: 3 }, false],
			[{ op: 'is', ...dots, types: [K.Dot] }, true],
			[{ op: 'child', ...dots, anchor: 'rest', of: isDot }, true],
			[{ op: 'child', ...dots, anchor: 'only', of: isDot }, false]
		];
		const natively = plans.map(([plan]) => treeOf(prefix!)!.query!.planHolds([nodeAddressOf(prefix!)!], plan, routeReadOf(prefix!))[0]);
		expect(natively).toEqual(plans.map(([, expected]) => expected));
		expect(plans.map(([plan]) => conditionReads(readRowsOf('python', hooks.querySlots), prefix!, { up: 0, via: [], plan }))).toEqual(natively);
	});

	it.each(['arena', 'object'] as const)('views a repeated keyword as its keywords, one by one, each by its kind id, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(python, { nodeStorage });
		const [prefix] = engine.parse('from ...a import b\n').$query().$descendants.ofType(engine.kinds.ImportPrefix);
		const { dots } = prefix!.$query();
		expect(prefix!.dots()).toBe(3);
		expect([...dots]).toEqual([K.Dot, K.Dot, K.Dot]);
		expect([...dots.ofType(K.Dot)]).toEqual([K.Dot, K.Dot, K.Dot]);
		expect(Array.from(dots.slice(1))).toEqual([K.Dot, K.Dot]);
		expect([dots.at(0), dots.at(-1), dots.at(3)]).toEqual([K.Dot, K.Dot, undefined]);
		expect([dots.includes(K.Dot), dots.some(() => true), dots.reduce((n) => n + 1, 0)]).toEqual([true, true, 3]);
		expect(dots.findIndex((dot, index) => dot === K.Dot && index === 2)).toBe(2);
	});

	it('views the one keyword of a slot that is set or not as true or false', () => {
		const [first, second] = descendants().ofType(K.FunctionDefinition);
		expect([[...first!.$query().async], [...second!.$query().async]]).toEqual([[first!.async()], [second!.async()]]);
	});

	it('evaluates over a slot view and over the children', () => {
		const defs = [
			...root
				.$query()
				.statements.ofType(K.FunctionDefinition)
				.where((c) => c.name.eq('e'))
		];
		expect(defs.map((fn) => firstLine(SOURCE, fn))).toEqual(['def e():']);
		const children = [
			...root
				.$query()
				.$children.ofType(K.FunctionDefinition)
				.where((c) => c.name.match(/^[ae]$/))
		];
		expect(children.map((fn) => firstLine(SOURCE, fn))).toEqual(['def a(x):', 'def e():']);
	});

	it('reads a variable of its callback again at each call, on a walk and on a slot view', () => {
		type Named = { where(condition: (slots: { readonly name: { eq(text: string): never } }) => never): Iterable<unknown> };
		const views = [descendants().ofType(K.FunctionDefinition), root.$query().statements] as unknown as readonly Named[];
		let wanted = 'a';
		const named = (slots: { readonly name: { eq(text: string): never } }): never => slots.name.eq(wanted);
		const found = (): readonly string[][] => views.map((view) => [...view.where(named)].map((node) => firstLine(SOURCE, node)));
		expect(found()).toEqual([['def a(x):'], ['def a(x):']]);
		wanted = 'e';
		expect(found()).toEqual([['def e():'], ['def e():']]);
	});

	it('an index-free filter gives the same items before or after ofType and where', () => {
		const keep = (fn: { name(): unknown }) => textOf(SOURCE, fn.name()) !== 'e';
		const before = Array.from(
			descendants()
				.ofType(K.FunctionDefinition)
				.where((c) => c.name.match(/^[a-z_]/))
				.filter(keep)
		).map(occurrence);
		const after = [
			...descendants()
				.ofType(K.FunctionDefinition)
				.filter(keep)
				.where((c) => c.name.match(/^[a-z_]/))
		].map(occurrence);
		expect(after).toEqual(before);
		const typedLate = [
			...descendants()
				.filter((node) => typeof node === 'number' || node.$type !== K.Block)
				.ofType(K.FunctionDefinition)
		].map(occurrence);
		expect(typedLate).toEqual([...descendants().ofType(K.FunctionDefinition)].map(occurrence));
	});

	it('never moves ofType or where past a callback that takes an index', () => {
		expect(
			Array.from(
				descendants()
					.filter((_, i) => i === 0)
					.ofType(K.FunctionDefinition)
			).map((fn) => firstLine(SOURCE, fn))
		).toEqual(['def a(x):']);
		expect(
			Array.from(
				descendants()
					.filter((_, i) => i === 1)
					.ofType(K.FunctionDefinition)
			)
		).toEqual([]);
		expect(
			Array.from(
				descendants()
					.filter((_, i) => i === 1)
					.ofType(K.FunctionDefinition)
					.where((c) => c.name.match(/./))
			)
		).toEqual([]);
	});

	it('refuses an unknown slot, a call, a plain predicate and a flagged pattern at the call', () => {
		const defs = descendants().ofType(K.FunctionDefinition);
		expect(() => defs.where((c) => (c as unknown as Record<string, { eq(t: string): never }>).nmae!.eq('x'))).toThrow(
			/not a slot/
		);
		expect(() => defs.where((c) => (c.name as unknown as () => never)())).toThrow();
		expect(() => defs.where((() => true) as never)).toThrow(/recorded condition/);
		expect(() => defs.where((c) => c.name.match(/a/i))).toThrow(/flags/);
		expect(() => defs.where((c) => c.name.match(/(a)\1/))).toThrow(/back-reference/);
	});

	it('refuses a pattern that grows too large for the native matcher when it runs', () => {
		const large = descendants()
			.ofType(K.FunctionDefinition)
			.where((c) => c.name.match(/\p{L}{1,1000}/u));
		expect(() => [...large]).toThrow(/grows too large/);
	});
});

describe('the view verbs', () => {
	const names = () =>
		descendants()
			.ofType(K.FunctionDefinition)
			.map((fn) => textOf(SOURCE, fn.name()));

	it('slice, at, find, findIndex, some, every, reduce and forEach read as an array would', () => {
		const all = [...names()];
		expect(Array.from(names().slice(1, 3))).toEqual(all.slice(1, 3));
		expect(Array.from(names().slice(-2))).toEqual(all.slice(-2));
		expect(names().at(2)).toBe(all.at(2));
		expect(names().at(-1)).toBe(all.at(-1));
		expect(names().find((name) => name.startsWith('_'))).toBe('_b');
		expect(names().findIndex((name) => name === 'e')).toBe(all.indexOf('e'));
		expect(names().some((name) => name === 'e')).toBe(true);
		expect(names().some((name) => name === '__init__')).toBe(false);
		expect(names().every((name) => name.length > 0)).toBe(true);
		expect(names().reduce((joined, name) => `${joined},${name}`)).toBe(all.join(','));
		const seen: string[] = [];
		names().forEach((name) => seen.push(name));
		expect(seen).toEqual(all);
		expect(() =>
			names()
				.filter(() => false)
				.reduce((a, b) => a + b)
		).toThrow(/empty view/);
	});

	it('counts slice and at bounds as an array does: truncated, NaN as zero', () => {
		const all = Array.from(names());
		expect(Array.from(names().slice(0, 2.5))).toEqual(all.slice(0, 2.5));
		expect(Array.from(names().slice(NaN))).toEqual(all.slice(NaN));
		expect(Array.from(names().slice(1.9, -1.5))).toEqual(all.slice(1.9, -1.5));
		expect(Array.from(descendants().ofType(K.FunctionDefinition).slice(0, 2.5)).length).toBe(2);
		expect(names().at(1.5)).toBe(all.at(1.5));
		expect(names().at(NaN)).toBe(all.at(NaN));
	});

	it('slices the declarative prefix before hydrating', () => {
		expect(
			Array.from(descendants().ofType(K.FunctionDefinition).slice(1, 3)).map((fn) => firstLine(SOURCE, fn))
		).toEqual(['def _b():', 'def e():']);
	});

	it('flatMap spreads an array result and a view runs again on each pass', () => {
		const view = descendants()
			.ofType(K.FunctionDefinition)
			.flatMap((fn) => [fn.$type, fn.$type]);
		expect([...view].length).toBe(6);
		expect([...view]).toEqual([...view]);
	});

	it('includes compares by $equals: a node a query reaches is $equals the node its accessor returns, never a built node', () => {
		const fn = root.statements()[0]!;
		const walked = descendants().ofType(K.FunctionDefinition);
		expect(walked.includes(fn as never)).toBe(true);
		expect(walked.find()?.$equals(fn)).toBe(true);
		expect(walked.includes(py.build.parameters() as never)).toBe(false);
	});
});

describe('refusals', () => {
	it('a built node has no $query, and engine.query names the way through render and parse', () => {
		const built = py.build.parameters();
		expect((built as { $query?: unknown }).$query).toBeUndefined();
		expect(() => py.query(built as never)).toThrow(/render it, parse the text, and query the root/);
	});

	it('a $with draft has no $query, and engine.query refuses it', () => {
		const fn = descendants().ofType(K.FunctionDefinition).find()!;
		const draft = fn.$with.name(py.build.identifier('z'));
		expect((draft as { $query?: unknown }).$query).toBeUndefined();
		expect(() => py.query(draft as never)).toThrow(/render it, parse the text, and query the root/);
	});

	describe.each(['object', 'arena'] as const)('a parsed leaf in %s storage', (nodeStorage) => {
		it('carries no $query or $snapshot, reached through a query or a slot read; engine.query gives its empty facet', async () => {
			const engine = await createEngine(python, { nodeStorage });
			const tree = engine.parse(SOURCE);
			const fn = tree.$query().$descendants.ofType(engine.kinds.FunctionDefinition).find()!;
			for (const leaf of [tree.$query().$descendants.ofType(engine.kinds.Identifier).find()!, fn.name()]) {
				expect(leaf.$type).toBe(engine.kinds.Identifier);
				expect('$query' in leaf).toBe(false);
				expect('$snapshot' in leaf).toBe(false);
				expect(Object.keys(engine.query(leaf))).toEqual(['$children', '$descendants']);
				expect(Array.from(engine.query(leaf).$descendants)).toEqual([]);
				expect(Array.from(engine.query(leaf).$children)).toEqual([]);
			}
			engine.dispose();
		});
	});

	it("a disposed engine's nodes refuse $query", async () => {
		const own = await createEngine(python);
		const parsed = own.parse('x = 1\n');
		own.dispose();
		expect(() => parsed.$query()).toThrow(/engine disposed/);
	});
});

describe('where on a boolean slot', () => {
	const ASYNC = 'async def a():\n    pass\ndef b():\n    pass\n';
	const tree = py.parse(ASYNC);
	const defs = () => tree.$query().$descendants.ofType(K.FunctionDefinition);
	const names = (view: Iterable<{ name(): unknown }>) => [...view].map((fn) => textOf(ASYNC, fn.name()));
	const present: QueryPlan = { op: 'present', ...slotOf(K.FunctionDefinition, 'async') };

	it('eq(true) selects the nodes whose keyword is present and eq(false) the others', () => {
		expect(names(defs().where((c) => c.async.eq(true)))).toEqual(['a']);
		expect(names(defs().where((c) => c.async.eq(false)))).toEqual(['b']);
	});

	it('selects natively what the JavaScript reference selects', () => {
		for (const [value, plan] of [
			[true, present],
			[false, { op: 'not', of: present }]
		] as const) {
			const native = names(defs().where((c) => c.async.eq(value)));
			const reference = names(defs().filter((fn) => holds(plan, { texts: () => (fn.async() ? ['async'] : []) })));
			expect(native).toEqual(reference);
		}
	});

	it('runs the presence leaf natively, pushed down with the kind', () => {
		const { root: data, tree: native } = py.diagnostics.parseAndRead(ASYNC);
		const steps: { kinds?: readonly number[]; plan?: unknown }[] = [];
		const query = (native as { query?: { descendants(step: { kinds?: readonly number[]; plan?: unknown }): unknown } }).query!;
		const walk = query.descendants;
		query.descendants = (step) => {
			steps.push(step);
			return walk(step);
		};
		const found = [
			...hooks
				.wrap(data, native)
				.$query()
				.$descendants.ofType(K.FunctionDefinition)
				.where((c) => c.async.eq(true))
		];
		expect(found).toHaveLength(1);
		expect(steps.every((step) => step.kinds?.[0] === K.FunctionDefinition && step.plan !== undefined)).toBe(true);
	});

	it('checks a condition before ofType by its shape only: each slot takes a text or a boolean, as its kind decides when it runs', () => {
		const all = tree.$query().$descendants as unknown as { where(c: (r: Record<string, { eq(v: unknown): unknown }>) => unknown): unknown };
		expect(() => all.where((c) => c.async!.eq(true))).not.toThrow();
		expect(() => all.where((c) => c.async!.eq('async'))).not.toThrow();
		expect(() => all.where((c) => c.async!.eq(42))).toThrow(/text to compare/);
	});

	it('names the kind and the slot when a slot is compared in the wrong form', () => {
		const loose = (c: unknown) => c as Record<string, { eq(v: unknown): never }>;
		expect(() => defs().where((c) => loose(c).name!.eq(true))).toThrow(/function_definition\.name/);
		expect(() => defs().where((c) => loose(c).async!.eq('async'))).toThrow(/function_definition\.async/);
	});

	it('refuses text and patterns on a boolean slot', () => {
		const loose = (c: unknown) => (c as Record<string, { eq(t: string): never; match(p: RegExp): never }>).async!;
		expect(() => defs().where((c) => loose(c).eq('async'))).toThrow(/eq\(true\)/);
		expect(() => defs().where((c) => loose(c).match(/a/))).toThrow(/eq\(true\)/);
	});
});
