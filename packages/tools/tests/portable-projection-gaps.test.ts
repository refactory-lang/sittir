import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { REPO_ROOT, readPortableTable } from '@sittir/codegen/grammars';
import type { PortableBuildArm, PortableBuildTable, PortableSlotRoute } from '@sittir/model/portable-table';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import rust from '@sittir/rust';
import type { PortableCondition, PortableRows, QueryPlan } from '@sittir/types';
import { bootstrapDir, isBootstrapped } from '../../codegen/src/bootstrap/bootstrap.ts';
import type { ProjectionEmitInput } from '../../codegen/src/emitters/inputs/portable-project.ts';
import { emitThroughPin } from '../../codegen/src/emitters/pinned/__tests__/support.ts';
import { projectionInputOf } from '../../codegen/src/emitters/projection-input.ts';
import { conditionReads, isProbe, probeOf } from '../../common/tests/support/probed.ts';
import { slotSubjects } from '../../common/tests/support/slot-subjects.ts';
import { nodeAddressOf, treeOf } from '../../common/src/utils.ts';
import { languageByName } from '../src/languages.ts';

type Node = { readonly $type: number };
type Project = (value: unknown, carried?: (node: Node, carry: unknown) => void) => unknown;
type Change = (table: PortableBuildTable) => PortableBuildTable;
type Read = { readonly [slot: string]: unknown };

type Grammar = 'python' | 'rust' | 'go' | 'typescript';

vi.setConfig({ testTimeout: FULL_PIPELINE_TIMEOUT });

mkdirSync(join(REPO_ROOT, 'packages/tools/node_modules/.cache'), { recursive: true });
const dir = mkdtempSync(join(REPO_ROOT, 'packages/tools/node_modules/.cache/portable-projection-gaps-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const rowsOf = async (grammar: Grammar): Promise<PortableRows> => ((await import(join(REPO_ROOT, 'packages', grammar, 'src/portable/index.ts'))) as { rows: PortableRows }).rows;
const inputFor = (grammar: Grammar, change: Change): Promise<ProjectionEmitInput> =>
	projectionInputOf(grammar, join(REPO_ROOT, 'packages', grammar, 'src'), join(REPO_ROOT, 'packages', grammar, '.sittir'), join(REPO_ROOT, 'packages', grammar, 'src/wrap.ts'), change(readPortableTable(grammar)!));

const projects = new Map<string, Promise<Project>>();
const generated = (grammar: Grammar, name: string, change: Change, edit: (input: ProjectionEmitInput) => ProjectionEmitInput = (input) => input): Promise<Project> => {
	const known = projects.get(name);
	if (known !== undefined) return known;
	const emitting = (async () => {
		const { text, diagnostics } = emitThroughPin('src/portable/project.ts', edit(await inputFor(grammar, change)));
		expect(diagnostics).toEqual([]);
		const file = join(dir, `${name}.ts`);
		writeFileSync(file, text!);
		return ((await import(file)) as { project: Project }).project;
	})();
	projects.set(name, emitting);
	return emitting;
};

const unchanged: Change = (table) => table;
const through =
	(...changes: readonly Change[]): Change =>
	(table) =>
		changes.reduce((held, change) => change(held), table);
const onArms =
	(path: string, change: (arm: PortableBuildArm, kinds: PortableBuildTable) => PortableBuildArm): Change =>
	(table) => ({ ...table, paths: { ...table.paths, [path]: { ...table.paths[path]!, arms: table.paths[path]!.arms.map((arm) => change(arm, table)) } } });
const onSlots = (path: string, change: (slot: PortableSlotRoute) => PortableSlotRoute): Change => onArms(path, (arm) => ({ ...arm, slots: arm.slots.map(change) }));

const LAMBDA = 'expression.lambda';
const RESOURCE = 'element.resource';
const FUNCTION = 'declaration.function';
const METHOD = 'declaration.member.method';
const ASSOCIATED = 'declaration.type.type_alias.associated';

const ownArmMissing = onArms(LAMBDA, (arm, table) =>
	table.folds?.[arm.kind] === undefined ? arm : { ...arm, slots: arm.slots.map((slot) => (slot.name === 'parameters' ? { ...slot, seats: slot.seats.filter((seat) => seat.within === undefined) } : slot)) }
);
const withJoinedParameters = onArms(FUNCTION, (arm) => {
	const [parameters, generics] = ['parameters', 'typeParameters'].map((name) => arm.slots.find((route) => route.name === name)!);
	return { ...arm, slots: [...arm.slots, { ...generics!, name: parameters!.name }] };
});
const withoutModifiers: Change = (table) => ({ ...table, paths: Object.fromEntries(Object.entries(table.paths).map(([path, row]) => [path, { ...row, arms: row.arms.map((arm) => ({ ...arm, modifiers: {} })) }])) });
const withoutOverride = onArms(METHOD, (arm) => ({ ...arm, facts: (arm.facts ?? []).filter((fact) => fact.modifier !== 'override') }));
const withoutContainerSlots: Change = (table) =>
	JSON.parse(JSON.stringify(table), (key, held: unknown) =>
		key === 'heldSlots' ? undefined : key === 'within' && Array.isArray(held) ? held.map(({ slots: _, ...container }: { readonly slots?: unknown }) => container) : held
	) as PortableBuildTable;

const withoutListStamp = onSlots(ASSOCIATED, (route) => {
	if (route.name !== 'bounds') return route;
	const { list: _list, ...unlisted } = route;
	return unlisted;
});
const textOnInline = onSlots(ASSOCIATED, (route) => (route.name === 'bounds' && route.steps.length === 1 ? { ...route, seats: route.seats.map((seat) => ({ ...seat, text: true as const })) } : route));
const withoutName = onArms(FUNCTION, (arm) => ({ ...arm, slots: arm.slots.filter((slot) => slot.name !== 'name') }));
const untoldCharacter = onArms('literal.character', (arm) => ({ ...arm, carriesNode: true as const }));
const floatWithoutSlots = onArms('literal.number.float', (arm) => ({ ...arm, numeric: [] }));
const floatArmWithoutNumber: Change = (table) => {
	const at = table.paths['literal.number.float']!;
	const { scalar, ...plain } = at.arms[0]!;
	return { ...table, paths: { ...table.paths, 'literal.number.float': { ...at, arms: [plain, { ...plain, kind: rust.kinds.IntegerLiteral, ...(scalar === undefined ? {} : { scalar }) }] } } };
};
const holdingItsContainer: Change = (table) => ({
	...table,
	paths: Object.fromEntries(
		Object.entries(table.paths).map(([path, row]) => [
			path,
			{
				...row,
				arms: row.arms.map((arm) => ({
					...arm,
					slots: arm.slots.map((slot) => ({
						...slot,
						seats: slot.seats.map((seat) => (seat.within?.some((container) => container.sets?.kind === rust.kinds.InnerAttributeItem) === true ? { ...seat, kinds: [...seat.kinds, rust.kinds.InnerAttributeItem] } : seat))
					}))
				}))
			}
		])
	)
});

describe.skipIf(!isBootstrapped(bootstrapDir())).each(['object', 'arena'] as const)('a generated read of what the corpora do not exercise, in %s storage', (nodeStorage) => {
	const readsOf = async (grammar: Grammar, project: Project, source: string) => {
		using engine = await createEngine(await languageByName(grammar as string), { api: 'strict', nodeStorage });
		const carries: { readonly text: string; readonly carry: unknown }[] = [];
		const read = project(engine.parse(source), (node, carry) => carries.push({ text: String(engine.render(node as never)).trim(), carry })) as { readonly statements: readonly Read[] };
		return { statements: read.statements, carries };
	};
	const pythonOnce = () => generated('python', 'python-own-arm', ownArmMissing);
	const rustOnce = () => generated('rust', 'rust-missing', through(withoutListStamp, withoutName, untoldCharacter, floatWithoutSlots));
	const rustTwice = () =>
		generated('rust', 'rust-other', through(textOnInline, holdingItsContainer, floatArmWithoutNumber), (input) => ({
			...input,
			entries: { ...input.entries, [rust.kinds.StringLiteral]: [{ path: 'literal.string', test: [], refinedBy: [], kindId: false }] }
		}));
	const committed = (grammar: Grammar = 'rust') => generated(grammar, `${grammar}-committed`, unchanged);
	const readOf = async (grammar: Grammar, source: string, kind: string) => {
		const project = await committed(grammar);
		using engine = await createEngine(await languageByName(grammar as string), { api: 'strict', nodeStorage });
		const file = engine.parse(source) as unknown as Node & { $query(): { readonly $descendants: Iterable<unknown> } };
		const node = [...file.$query().$descendants].find((held): held is Node => typeof held === 'object' && held !== null && engine.trivia.kindName((held as Node).$type) === kind)!;
		const carries: { readonly text: string; readonly carry: unknown }[] = [];
		const read = project(node, (held, carry) => carries.push({ text: String(engine.render(held as never)).trim(), carry }));
		return { read, carries };
	};

	it("reads a node its own arm's seats miss through its fold's other arm", async () => {
		const { statements, carries } = await readsOf('python', await pythonOnce(), 'f = lambda a: a\n');
		expect(statements[0]!.value).toEqual({ $path: LAMBDA, parameters: ['a'], body: 'a' });
		expect(carries).toEqual([]);
	});

	it('enters a step only where the node is of the kinds it names: a parenthesized expression is no as_pattern', async () => {
		const project = await pythonOnce();
		const itemOf = async (source: string) => ((await readsOf('python', project, source)).statements[0]!.resources as readonly unknown[])[0];
		expect(await itemOf('with (a), b:\n    pass\n')).toEqual({ $path: RESOURCE, value: { $path: 'expression.parenthesized', expression: 'a' } });
		expect(await itemOf('with a as b:\n    pass\n')).toEqual({ $path: RESOURCE, value: 'a', target: 'b' });
	});

	it('throws for a verbatim node of a kind that lists no scanned slot', async () => {
		const input = await inputFor('python', unchanged);
		const { kind } = input.arms.find((arm) => input.tokens[arm.kind] === undefined)!;
		const project = await pythonOnce();
		expect(() => project({ $type: kind, $verbatim: 'text' })).toThrow(`portable read: python's ${input.kindNames[kind]} token "text" reads verbatim`);
	});

	it('removes the anchored first item beside a joined name', async () => {
		const project = await generated('python', 'python-joined', withJoinedParameters);
		const { statements } = await readsOf('python', project, 'def f[T](a):\n    """doc"""\n    return a\n');
		const parameter = { $path: 'declaration.type_parameter', name: 'T', bounds: [] };
		expect(statements[0]).toMatchObject({ $path: FUNCTION, parameters: ['a', parameter], typeParameters: [parameter], doc: expect.anything(), statements: [{ $path: 'statement.return' }] });
	});

	it('reports each carried node of a joined arm once where an unreadable modifier keeps the arm whole', async () => {
		const project = await generated('python', 'python-kept', through(withJoinedParameters, withoutModifiers));
		const source = 'async def f[T](a: int, *args, **kw): ...';
		const { carries } = await readsOf('python', project, `${source}\n`);
		expect(carries).toEqual([{ text: source, carry: { reason: 'modifiers', modifiers: ['async'] } }]);
	});

	it('leaves the item of a fact its path does not declare in the slot the container carries, and keeps the node whole where no slot carries it', async () => {
		const source = 'class A:\n    @override\n    def f(self):\n        pass\n';
		const left = await readsOf('python', await generated('python', 'python-undeclared', withoutOverride), source);
		expect(left.carries).toEqual([]);
		const [member] = left.statements[0]!.members as readonly Read[];
		expect(member).toMatchObject({ $path: METHOD, decorators: ['override'] });
		expect(member).not.toHaveProperty('$modifiers');
		expect(member).not.toHaveProperty('$at');
		const whole = await readsOf('python', await generated('python', 'python-unheld', through(withoutOverride, withoutContainerSlots)), source);
		expect(whole.carries.map(({ carry }) => carry)).toContainEqual({ reason: 'modifiers', modifiers: ['override'] });
	});

	it('reads two list routes of one name that can both hold items in item order, and an empty list where neither does', async () => {
		const memberOf = async (source: string) => ((await readsOf('rust', await committed(), source)).statements[0]!.members as readonly unknown[])[0];
		const predicate = { $path: 'element.predicate', bounded: 'Self', bounds: ['Sized'] };
		expect(await memberOf('trait T { type A: Clone + Send where Self: Sized; }\n')).toMatchObject({ $path: ASSOCIATED, bounds: ['Clone', 'Send', predicate] });
		expect(await memberOf('trait T { type A where Self: Sized; }\n')).toMatchObject({ $path: ASSOCIATED, bounds: [predicate] });
		expect(await memberOf('trait T { type A; }\n')).toMatchObject({ $path: ASSOCIATED, bounds: [] });
	});

	it('joins routes whose lists come from repeated seats, not a list stamp', async () => {
		const memberOf = async (source: string) => ((await readsOf('rust', await rustOnce(), source)).statements[0]!.members as readonly Read[])[0]!;
		expect(await memberOf('trait T { type A: Clone + Send where Self: Sized; }\n')).toMatchObject({ bounds: ['Clone', 'Send', { $path: 'element.predicate' }] });
		expect((await memberOf('trait T { type A; }\n')).$path).toBe(ASSOCIATED);
	});

	it('reads a single contributing route of a joined name with its own seats and mode', async () => {
		const { statements } = await readsOf('rust', await rustTwice(), 'trait T { type A: Clone + Send; }\n');
		expect(statements[0]!.members).toMatchObject([{ $path: ASSOCIATED, bounds: ['Clone', 'Send'] }]);
	});

	it("reads the count of a split list's items before its second place, only when an item follows it", async () => {
		const bounded = (bound: string) => ({ $path: 'element.predicate', bounded: 'T', bounds: [bound] });
		const aliasOf = async (source: string) => (await readsOf('rust', await committed(), source)).statements[0]!;
		expect(await aliasOf('type A<T> where T: Clone = Vec<T> where T: Copy;\n')).toMatchObject({ bounds: [bounded('Clone'), bounded('Copy')], split: 1 });
		expect(await aliasOf('type A<T> = Vec<T> where T: Copy;\n')).toMatchObject({ bounds: [bounded('Copy')], split: 0 });
		const leading = await aliasOf('type A<T> where T: Clone = Vec<T>;\n');
		expect(leading).toMatchObject({ bounds: [bounded('Clone')] });
		expect(leading).not.toHaveProperty('split');
		expect(await aliasOf('type A<T> = Vec<T>;\n')).toMatchObject({ bounds: [] });
	});

	it('projects the parts of a joined name only when more than one contributes or a split is counted', async () => {
		const { text } = emitThroughPin('src/portable/project.ts', await inputFor('rust', unchanged));
		const reads = text!.match(/const bounds_i\d+ = .*/g) ?? [];
		expect(reads.length).toBeGreaterThan(1);
		expect(reads.filter((line) => !line.includes('= bounds_flat && '))).toEqual([]);
	});

	it('reads a container whose element set holds the container itself as its element with the modifier the container sets', async () => {
		const { statements } = await readsOf('rust', await rustTwice(), 'fn f() {\n    #![allow(x)]\n    g();\n}\n');
		expect((statements[0]!.statements as readonly unknown[])[0]).toMatchObject({ $path: 'attribute', $modifiers: ['inner'], path: 'allow' });
	});

	it('keeps a container whole where its element, a text or a path with no slot for them, cannot state the slots the container holds', async () => {
		const project = await generated(
			'rust',
			'rust-unclaimed-container',
			(table) => ({ ...table, paths: { ...table.paths, 'declaration.parameter': { ...table.paths['declaration.parameter']!, arms: table.paths['declaration.parameter']!.arms.filter((arm) => arm.kind !== rust.kinds.AttributedParameter) } } }),
			(input) => ({ ...input, entries: { ...input.entries, [rust.kinds.AttributedParameter]: [] } })
		);
		const parametersOf = ({ statements }: { readonly statements: readonly Read[] }) => (statements[0]!.value as Read).parameters;
		const whole = await readsOf('rust', project, 'type F = fn(#[a] KindId, #[b] u16, #[c] x::Y, u8, #[d] z: u8);\n');
		expect(whole.carries).toEqual(['#[a] KindId', '#[b] u16', '#[c] x::Y'].map((text) => ({ text, carry: { reason: 'unread', slot: 'attributeItem' } })));
		expect((parametersOf(whole) as readonly unknown[]).slice(3)).toMatchObject(['u8', { $path: 'declaration.parameter', name: 'z', attributes: [{ $path: 'attribute', path: 'd' }] }]);
		expect(parametersOf(await readsOf('rust', project, 'type F = fn(KindId, u16, x::Y);\n'))).toEqual(['KindId', 'u16', { $path: 'identifier.qualified', qualifier: 'x', name: 'Y' }]);
	});

	it.each([
		['a named child no slot reads', rustOnce, 'fn f() {}', { reason: 'unread', slot: 'name' }, 'fn f() {}'],
		['an arm whose slot cannot tell its value from an earlier arm', rustOnce, "const X: char = 'x';", { reason: 'text' }, "'x'"],
		['an arm with no slots that spell its value', rustOnce, 'const X: f64 = 1.5;', { reason: 'scalar' }, '1.5'],
		['an arm of a number path that takes no number', rustTwice, 'const X: f64 = 1.5;', { reason: 'scalar' }, '1.5'],
		['an arm whose presets the node contradicts', rustTwice, 'const X: () = c"foo";', { reason: 'preset' }, 'c"foo"']
	] as const)('keeps a node with %s whole', async (_case, project, source, carry, text) => {
		expect((await readsOf('rust', await project(), `${source}\n`)).carries).toEqual([{ text, carry }]);
	});

	it.each([
		['arguments no slot reads', 'go', 'package a\nvar c = g(1, y)\n', 'call_expression', 'g(1, y)', 'arguments'],
		['two results where the slot takes one', 'go', 'package a\nfunc f() (int, error) {}\n', 'function_declaration', 'func f() (int, error) {}', 'returnType'],
		['two targets where the slot takes one', 'go', 'package a\nfunc f() { a, b = b, a }\n', 'assignment_statement', 'a, b = b, a', 'left'],
		['a receiver among parameters that take none', 'rust', 'type F = fn(self: X);\n', 'function_type_pointer', 'fn(self: X)', 'elements'],
		['a label on the body a path passes', 'rust', "fn f() 'a: {}\n", 'function_item', "fn f() 'a: {}", 'label'],
		['a receiver a lambda has no slot for', 'typescript', 'const f = (this: X) => 1;\n', 'arrow_function', '(this: X) => 1', 'elements']
	] as const)('keeps a node whole that holds %s', async (_case, grammar, source, kind, text, slot) => {
		expect((await readOf(grammar, source, kind)).carries).toEqual([{ text, carry: { reason: 'unread', slot } }]);
	});

	it('reads the same kinds where the slots take all they hold', async () => {
		const clean = async (grammar: Grammar, source: string, kind: string) => {
			const { read, carries } = await readOf(grammar, source, kind);
			expect(carries).toEqual([]);
			return read;
		};
		expect(await clean('go', 'package a\nfunc f() (error) {}\n', 'function_declaration')).toMatchObject({ returnType: { $path: 'declaration.parameter', type: 'error' } });
		expect(await clean('go', 'package a\nfunc f() { a = b }\n', 'assignment_statement')).toEqual({ $path: 'expression.assignment', left: 'a', operator: '=', right: 'b' });
		expect(await clean('go', 'package a\ntype A = Foo[Bar[T]]\n', 'generic_type')).toEqual({ $path: 'type.expression.instantiation', type: 'Foo', typeArguments: [{ $path: 'type.expression.instantiation', type: 'Bar', typeArguments: ['T'] }] });
		expect(await clean('rust', 'fn f() { h(#[a] x); }\n', 'call_expression')).toMatchObject({ $path: 'expression.call', arguments: [{ $path: 'argument', attributes: [{ $path: 'attribute', path: 'a' }], value: 'x' }] });
		expect(await clean('python', 'a[1, 2]\n', 'subscript')).toMatchObject({ $path: 'expression.subscript', index: { $path: 'expression.collection.tuple.bare' } });
		expect(await clean('python', 'if x:\n', 'if_statement')).toMatchObject({ $path: 'statement.if', statements: [] });
	});
});

interface Tested {
	readonly name: string;
	readonly kind: string;
	readonly plan: (subject: ReturnType<typeof slotSubjects>, kinds: Readonly<Record<string, number>>) => QueryPlan;
	readonly sources: readonly (readonly [source: string, holds: boolean])[];
}

const TESTED = {
	rust: [
		{
			name: 'two steps past the first value, which two values may meet',
			kind: 'TupleTypeElements',
			plan: (subject, kinds) => {
				const rest = (type: string): QueryPlan => ({ op: 'child', ...subject(kinds.TupleTypeElements!, 'items'), anchor: 'rest', of: { op: 'is', self: true, types: [kinds[type]!] } });
				return { op: 'and', of: [rest('U8Keyword'), rest('Identifier')] };
			},
			sources: [
				['type T = (A, u8, B);\n', true],
				['type T = (A, B, u8);\n', true],
				['type T = (u8, A);\n', false]
			]
		},
		{
			name: 'a step to the first value, by what only a node holds',
			kind: 'TupleTypeElements',
			plan: (subject, kinds) => ({ op: 'child', ...subject(kinds.TupleTypeElements!, 'items'), anchor: 'first', of: { op: 'eq', ...subject(kinds.ReferenceType!, 'type'), text: 'str' } }),
			sources: [
				['type T = (&str, u8);\n', true],
				['type T = (u8, &str);\n', false]
			]
		},
		{
			name: 'a step into a token, whose parts are no values it holds',
			kind: 'IntegerLiteralDecimal',
			plan: (subject, kinds) => ({ op: 'child', ...subject(kinds.IntegerLiteralDecimal!, 'suffix'), of: { op: 'not', of: { op: 'is', self: true, types: [kinds.Identifier!] } } }),
			sources: [['const N: u8 = 1u8;\n', false]]
		},
		{
			name: 'a step to a unit, tested by what it is not',
			kind: 'Parameter',
			plan: (subject, kinds) => ({ op: 'child', ...subject(kinds.Parameter!, 'type'), of: { op: 'not', of: { op: 'is', self: true, types: [kinds.U16Keyword!] } } }),
			sources: [
				['fn f(a: u8) {}\n', true],
				['fn f(a: u16) {}\n', false]
			]
		}
	],
	python: [
		{
			name: 'a keyword counted as often as it is written',
			kind: 'ImportPrefix',
			plan: (subject, kinds) => ({ op: 'count', ...subject(kinds.ImportPrefix!, 'dots'), min: 2 }),
			sources: [
				['from .a import b\n', false],
				['from ..a import b\n', true]
			]
		}
	]
} satisfies { readonly [G in Grammar]?: readonly Tested[] };

describe.skipIf(!isBootstrapped(bootstrapDir())).each(Object.entries(TESTED) as [Grammar, readonly Tested[]][])('a condition of %s reads the same in the generated reader, in the classifier and natively', async (grammar, tested) => {
	const rows = await rowsOf(grammar);
	const language = await languageByName(grammar as string);
	const kinds = await (async () => {
		using engine = await createEngine(language);
		return engine.kinds as unknown as Readonly<Record<string, number>>;
	})();
	const conditionOf = ({ plan }: Tested): PortableCondition => ({ up: 0, via: [], plan: plan(slotSubjects(rows.querySlots), kinds) });
	const pathOf = async (each: Tested): Promise<(node: object) => string | undefined> => {
		const input = await inputFor(grammar, unchanged);
		const entries = { ...input.entries, [kinds[each.kind]!]: [{ ...probeOf(conditionOf(each)), refinedBy: [], kindId: false }] };
		const { text, diagnostics } = emitThroughPin('src/portable/project.ts', { ...input, entries, retain: ['pathOf'] });
		expect(diagnostics).toEqual([]);
		const file = join(dir, `condition-${grammar}-${tested.indexOf(each)}.ts`);
		writeFileSync(file, `${text}\nexport { pathOf };\n`);
		return ((await import(file)) as { pathOf: (node: object) => string | undefined }).pathOf;
	};
	const generated = new Map<Tested, ReturnType<typeof pathOf>>();
	const generatedPath = (each: Tested) => generated.get(each) ?? generated.set(each, pathOf(each)).get(each)!;

	describe.each(['arena', 'object'] as const)('in %s storage', (nodeStorage) => {
		it.each(tested)('$name', async (each) => {
			using engine = await createEngine(language, { nodeStorage });
			const path = await generatedPath(each);
			for (const [source, expected] of each.sources) {
				const [node] = engine.query(engine.parse(source)).$descendants.ofType(kinds[each.kind] as never) as Iterable<{ readonly $type: number }>;
				const condition = conditionOf(each);
				const native = treeOf(node!)!.query!.planHolds([nodeAddressOf(node as never)!], condition.plan as QueryPlan)[0];
				expect({ source, native, classified: conditionReads(rows, node!, condition), generated: isProbe(path(node!)) }).toEqual({ source, native: expected, classified: expected, generated: expected });
			}
		});
	});
});

interface Together {
	readonly name: string;
	readonly kind: string;
	readonly condition: (subject: ReturnType<typeof slotSubjects>, kinds: Readonly<Record<string, number>>) => PortableCondition;
	readonly sources: readonly (readonly [source: string, holds: boolean])[];
}

const TOGETHER: readonly Together[] = [
	{
		name: 'the first value among theirs, where the parts of a token are none',
		kind: 'ArrayExpressionListElements',
		condition: (subject, kinds) => {
			const own = (kind: string, slot: string) => subject(kinds[kind]!, slot).slots;
			const calls: QueryPlan = { op: 'count', min: 1, ...subject(kinds.CallExpression!, 'function') };
			return {
				up: 0,
				via: [subject(kinds.ArrayExpressionListElements!, 'items')],
				plan: { op: 'child', slots: { ...own('IntegerLiteralDecimal', 'content'), ...own('ReferenceExpressionBare', 'argument') }, anchor: 'first', of: calls }
			};
		},
		sources: [
			['const Y: u8 = [1u8, &g(y)];\n', true],
			['const Y: u8 = [1u8, &y];\n', false]
		]
	},
	{
		name: 'two steps through a slot of one value, which two of the nodes may meet',
		kind: 'TupleTypeElements',
		condition: (subject, kinds) => {
			const target = (type: string): QueryPlan => ({ op: 'child', ...subject(kinds.ReferenceType!, 'type'), of: { op: 'is', self: true, types: [kinds[type]!] } });
			return { up: 0, via: [subject(kinds.TupleTypeElements!, 'items')], plan: { op: 'and', of: [target('U8Keyword'), target('Identifier')] } };
		},
		sources: [
			['type T = (&u8, &A);\n', true],
			['type T = (&u8, &u8);\n', false]
		]
	}
];

describe.skipIf(!isBootstrapped(bootstrapDir())).each(['arena', 'object'] as const)('a condition over the nodes its steps reach together reads the same in the generated reader and the classifier, in %s storage', (nodeStorage) => {
	it.each(TOGETHER)('$name', async ({ kind, condition: conditionOf, sources }) => {
		const rows = await rowsOf('rust');
		using engine = await createEngine(rust, { nodeStorage });
		const kinds = engine.kinds as unknown as Readonly<Record<string, number>>;
		const condition = conditionOf(slotSubjects(rows.querySlots), kinds);
		const input = await inputFor('rust', unchanged);
		const { text, diagnostics } = emitThroughPin('src/portable/project.ts', { ...input, entries: { ...input.entries, [kinds[kind]!]: [{ ...probeOf(condition), refinedBy: [], kindId: false }] }, retain: ['pathOf'] });
		expect(diagnostics).toEqual([]);
		const file = join(dir, `together-${kind}-${nodeStorage}.ts`);
		writeFileSync(file, `${text}\nexport { pathOf };\n`);
		const { pathOf } = (await import(file)) as { pathOf: (node: object) => string | undefined };
		for (const [source, expected] of sources) {
			const [node] = engine.query(engine.parse(source)).$descendants.ofType(kinds[kind] as never) as Iterable<{ readonly $type: number }>;
			expect({ source, classified: conditionReads(rows, node!, condition), generated: isProbe(pathOf(node!)) }).toEqual({ source, classified: expected, generated: expected });
		}
	});
});

type SubjectsOf = (kind: string, slot: string) => ReturnType<ReturnType<typeof slotSubjects>>['slots'];

const SHARING: readonly { readonly name: string; readonly tests: (of: SubjectsOf) => readonly QueryPlan[]; readonly sources: readonly (readonly [source: string, modifiers: readonly string[]])[] }[] = [
	{
		name: 'one accessor on two kinds',
		tests: (of) => [
			{ op: 'eq', slots: of('BaseFieldInitializer', 'value'), text: 'nope' },
			{ op: 'eq', slots: of('FieldInitializer', 'value'), text: 'z' }
		],
		sources: [
			['const S: A = B { a: x, #[q] b: y, c: z };\n', ['m1']],
			['const S: A = B { a: x, ..z };\n', []]
		]
	},
	{
		name: 'the same accessors on the same kinds, each kind by another one',
		tests: (of) => [
			{ op: 'eq', slots: { ...of('FieldInitializer', 'name'), ...of('BaseFieldInitializer', 'value'), ...of('ShorthandFieldInitializer', 'name') }, text: 'nope' },
			{ op: 'eq', slots: { ...of('FieldInitializer', 'value'), ...of('BaseFieldInitializer', 'value'), ...of('ShorthandFieldInitializer', 'name') }, text: 'z' }
		],
		sources: [
			['const S: A = B { a: x, b: z };\n', ['m1']],
			['const S: A = B { z: x, b: y };\n', []]
		]
	}
];

describe.skipIf(!isBootstrapped(bootstrapDir()))('a generated reader whose facts read lists of the same name', () => {
	it.each(SHARING)('reads each fact its own list, as the classifier does: $name', async ({ name: shared, tests: testsOf, sources }) => {
		const rows = await rowsOf('rust');
		using engine = await createEngine(rust, { nodeStorage: 'object' });
		const kinds = engine.kinds as unknown as Readonly<Record<string, number>>;
		const subject = slotSubjects(rows.querySlots);
		const container = kinds.FieldInitializerListElements!;
		const tests = testsOf((kind, slot) => subject(kinds[kind]!, slot).slots);
		const input = await inputFor('rust', unchanged);
		const arm = input.arms.find((found) => found.arm.slots.length > 0)!;
		const facts = tests.map((test, i) => ({ name: `f${i}`, modifier: `m${i}`, container, slot: 'held', items: subject(container, 'items'), test }));
		const name = `placed${arm.kind}_${container}`;
		const { text, diagnostics } = emitThroughPin('src/portable/project.ts', { ...input, arms: input.arms.map((found) => (found === arm ? { ...arm, facts, readable: ['m0', 'm1'] } : found)), retain: [name] });
		expect(diagnostics).toEqual([]);
		const file = join(dir, `lists-${SHARING.findIndex((held) => held.name === shared)}.ts`);
		writeFileSync(file, `${text}\nexport { ${name} as placed };\n`);
		const { placed } = (await import(file)) as { placed: (node: object, container: object) => { readonly modifiers: readonly string[] } | undefined };
		for (const [source, expected] of sources) {
			const [list] = engine.query(engine.parse(source)).$descendants.ofType(container as never) as Iterable<{ readonly $type: number; items(): readonly { readonly $type: number }[] }>;
			const classified = tests.flatMap((plan, i) => (list!.items().some((item) => conditionReads(rows, item, { up: 0, via: [], plan })) ? [`m${i}`] : []));
			expect({ source, classified, generated: placed(list!, list!)?.modifiers ?? [] }).toEqual({ source, classified: expected, generated: expected });
		}
	});
});

describe.skipIf(!isBootstrapped(bootstrapDir()))('a generated reader whose decorator facts set one modifier', () => {
	it('writes the modifier list as the one conditional list, not a spread of it', async () => {
		const input = await inputFor('python', unchanged);
		const single = { ...input, arms: input.arms.map((arm) => ({ ...arm, facts: arm.facts.filter((fact) => fact.modifier !== 'static') })) };
		const { text, diagnostics } = emitThroughPin('src/portable/project.ts', single);
		expect(diagnostics).toEqual([]);
		expect(text).toContain("['override']");
		expect(text).not.toMatch(/modifiers: \[\s*\.\.\./);
	});
});
