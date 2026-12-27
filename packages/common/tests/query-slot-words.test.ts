import { afterAll, describe, expect, it } from 'vitest';
import type { QueryPlan } from '@sittir/types';
import python from '@sittir/python';
import regex from '@sittir/regex';
import rust from '@sittir/rust';
import scm from '@sittir/scm';
import typescript from '@sittir/typescript';
import csharp from '../../csharp/src/index.ts';
import go from '../../go/src/index.ts';
import java from '../../java/src/index.ts';
import { hooks as goHooks } from '../../go/src/api.ts';
import { hooks as pythonHooks } from '../../python/src/api.ts';
import { hooks as rustHooks } from '../../rust/src/api.ts';
import { hooks as typescriptHooks } from '../../typescript/src/api.ts';
import { createEngine } from '../src/create-engine.ts';
import { sourceTextOf } from '../src/node-data.ts';
import { routeReadOf } from '../src/record-view.ts';
import { nodeAddressOf, treeOf } from '../src/utils.ts';
import { conditionReads, readRowsOf, type ReadRows } from './support/probed.ts';
import { slotSubjects } from './support/slot-subjects.ts';

type Node = { readonly $type: number };
type Queried = Node & { $query(): { readonly $children: Iterable<unknown>; readonly $descendants: Iterable<unknown> & { ofType(kind: number): Iterable<Node> } } };
type Engine = { readonly trivia: { kindName(kind: number): string | undefined }; parse(source: string): unknown; dispose(): void };

const STORAGES = ['arena', 'object'] as const;

const queried = (item: unknown): item is Queried => typeof item === 'object' && item !== null && '$query' in item;

const nthOf = (root: unknown, kind: number, nth = 0): Node => {
	const node = [...(root as Queried).$query().$descendants.ofType(kind)][nth];
	if (node === undefined) throw new Error(`no node ${nth} of kind ${kind}`);
	return node;
};

const answersOf = (rows: ReadRows, node: Node, plan: QueryPlan) => ({
	native: treeOf(node)!.query!.planHolds([nodeAddressOf(node as never)!], plan, routeReadOf(node))[0],
	javascript: conditionReads(rows, node, { up: 0, via: [], plan })
});

const [rustRows, typescriptRows, pythonRows, goRows] = [
	readRowsOf('rust', rustHooks.querySlots),
	readRowsOf('typescript', typescriptHooks.querySlots),
	readRowsOf('python', pythonHooks.querySlots),
	readRowsOf('go', goHooks.querySlots)
];

describe.each(STORAGES)('a word in a slot, in %s storage', async (nodeStorage) => {
	const ts = await createEngine(typescript, { nodeStorage });
	const py = await createEngine(python, { nodeStorage });
	const gos = await createEngine(go, { nodeStorage });
	const rs = await createEngine(rust, { nodeStorage });
	afterAll(() => [ts, py, gos, rs].forEach((engine) => engine.dispose()));

	const unwritten = [
		{ grammar: 'typescript', source: 'foo()\nbar();\n', kind: () => ts.kinds.ExpressionStatement as number, slot: 'terminator', text: '\n', rows: typescriptRows, querySlots: typescriptHooks.querySlots, engine: () => ts as unknown as Engine },
		{ grammar: 'python', source: 'while f():\n', kind: () => py.kinds.SuiteEmpty as number, slot: 'newline', text: '\n', rows: pythonRows, querySlots: pythonHooks.querySlots, engine: () => py as unknown as Engine },
		{ grammar: 'go', source: 'package main\n\nvar x = 0\n', kind: () => gos.kinds.PackageClause as number, slot: 'terminator', text: '\n', rows: goRows, querySlots: goHooks.querySlots, engine: () => gos as unknown as Engine }
	];

	it.each(unwritten)("a word $grammar's source does not spell out as its kind does has its kind's own text, natively and in JavaScript", ({ source, kind, slot, text, rows, querySlots, engine }) => {
		const node = nthOf(engine().parse(source), kind());
		const subject = slotSubjects(querySlots)(kind(), slot);
		expect(answersOf(rows, node, { op: 'eq', ...subject, text })).toEqual({ native: true, javascript: true });
		expect(answersOf(rows, node, { op: 'eq', ...subject, text: '' })).toEqual({ native: false, javascript: false });
	});

	it('a built statement whose terminator is the automatic semicolon answers as the parsed one', () => {
		const terminator = slotSubjects(typescriptHooks.querySlots)(ts.kinds.ExpressionStatement, 'terminator');
		const build = ts.build as unknown as {
			expressionStatement(expression: unknown, options: { terminator: string }): Node;
			callExpression: { call(fields: { callee: string; arguments: unknown }): unknown };
			arguments(): unknown;
		};
		const built = build.expressionStatement(build.callExpression.call({ callee: 'foo', arguments: build.arguments() }), { terminator: '\n' });
		const parsed = nthOf(ts.parse('foo()\nbar();\n'), ts.kinds.ExpressionStatement);
		for (const text of ['\n', '']) {
			const plan: QueryPlan = { op: 'eq', ...terminator, text };
			const answers = answersOf(typescriptRows, parsed, plan);
			expect(conditionReads(typescriptRows, built, { up: 0, via: [], plan }), JSON.stringify(text)).toBe(answers.javascript);
			expect(answers.native, JSON.stringify(text)).toBe(answers.javascript);
		}
	});

	it("a word the parser adds to broken code has its kind's own text, and the root lists it as missing", () => {
		const root = ts.parse('{type} from "./a"') as unknown as Node & { readonly $errors: readonly { readonly kind: string; readonly span: { readonly start: number; readonly end: number } }[] };
		const terminator = slotSubjects(typescriptHooks.querySlots)(ts.kinds.ExpressionStatement, 'terminator');
		const repaired = nthOf(root, ts.kinds.ExpressionStatement, 1);
		expect(answersOf(typescriptRows, repaired, { op: 'eq', ...terminator, text: ';' })).toEqual({ native: true, javascript: true });
		expect(answersOf(typescriptRows, repaired, { op: 'eq', ...terminator, text: '' })).toEqual({ native: false, javascript: false });
		expect(root.$errors.filter((error) => error.kind === 'missing').map((error) => error.span)).toEqual([{ start: 11, end: 11 }]);
	});

	it('a word the parser adds to broken code prints through templates alone', () => {
		const source = 'private async() {}';
		const root = ts.parse(source);
		if (ts.isErrorNode(root)) throw new Error('the parser repairs this source');
		expect(String(root)).toBe(source);
		expect(ts.diagnostics.renderTemplates(root)).toBe('private async();\n{}');
	});

	it("a word with broken code between its tokens has its kind's own text", () => {
		const returned = nthOf(rs.parse('fn f() { return ( @ ); }\n'), rs.kinds.ReturnExpression);
		const expression = slotSubjects(rustHooks.querySlots)(rs.kinds.ReturnExpression, 'expression');
		expect(answersOf(rustRows, returned, { op: 'eq', ...expression, text: '()' })).toEqual({ native: true, javascript: true });
		expect(answersOf(rustRows, returned, { op: 'eq', ...expression, text: '( @ )' })).toEqual({ native: false, javascript: false });
	});

	it('a node of parts the parser adds to broken code has no text of its own', () => {
		const declared = nthOf(gos.parse('package p\n\nfunc f() { x := }\n'), gos.kinds.ShortVarDeclaration);
		const values = slotSubjects(goHooks.querySlots)(gos.kinds.ShortVarDeclaration, 'values');
		expect(answersOf(goRows, declared, { op: 'eq', ...values, text: '' })).toEqual({ native: true, javascript: true });
	});
});

const LANGUAGES = { rust, typescript, python, go, java, csharp, regex, scm } as const;

type Grammar = keyof typeof LANGUAGES;

const engines = new Map<string, Engine>();

const engineOf = async (grammar: Grammar, nodeStorage: (typeof STORAGES)[number]): Promise<Engine> => {
	const key = `${grammar} ${nodeStorage}`;
	if (!engines.has(key)) engines.set(key, (await createEngine(LANGUAGES[grammar] as never, { nodeStorage })) as unknown as Engine);
	return engines.get(key)!;
};

afterAll(() => engines.forEach((engine) => engine.dispose()));

const itemOf = (engine: Engine, item: unknown): string =>
	typeof item === 'number' ? `#${engine.trivia.kindName(item)}` : `${engine.trivia.kindName((item as Node).$type)} ${JSON.stringify(sourceTextOf(item as object))}`;

const childrenOf = (engine: Engine, root: unknown): readonly string[] =>
	[root, ...(root as Queried).$query().$descendants].filter(queried).map((node) => `${itemOf(engine, node)}: ${[...node.$query().$children].map((item) => itemOf(engine, item)).join(', ')}`);

const HIDDEN: readonly { readonly grammar: Grammar; readonly source: string; readonly hidden?: string }[] = [
	{ grammar: 'rust', source: 'if a && let b = c {}\n', hidden: '_let_chain' },
	{ grammar: 'typescript', source: 'foo! = bar\n', hidden: '_lhs_expression' },
	{ grammar: 'python', source: 'c(e, f=g)\nmatch x:\n    case [a, *b]:\n        pass\n', hidden: '_simple_statements' },
	{ grammar: 'java', source: 'class A { A() { new Box<>(); } }\n', hidden: '_unqualified_object_creation_expression' },
	{ grammar: 'go', source: 'package p\n\nfunc f() { g(1) }\n' },
	{ grammar: 'csharp', source: 'class C { void M() { g(1); } }\n' },
	{ grammar: 'regex', source: '(a|[b-c])+' },
	{ grammar: 'scm', source: '((identifier) @a (#eq? @a "b"))\n' }
];

describe('the items of a query', () => {
	it.each(HIDDEN)('$grammar: the children of each node are the same items in both storages, a hidden kind included where the grammar has one', async ({ grammar, source, hidden }) => {
		const [arena, object] = await Promise.all(STORAGES.map(async (nodeStorage) => {
			const engine = await engineOf(grammar, nodeStorage);
			return childrenOf(engine, engine.parse(source));
		}));
		expect(arena).toEqual(object);
		if (hidden !== undefined) expect(arena!.some((line) => line.startsWith(`${hidden} `) && !line.endsWith(': ')), `a ${hidden} with items`).toBe(true);
	});

	const MALFORMED: readonly { readonly grammar: Grammar; readonly source: string }[] = [
		{ grammar: 'rust', source: 'fn f() { /* c */ let x = ; }\nstruct S { a: }\nimpl' },
		{ grammar: 'rust', source: 'use a::{b,; // c\n' },
		{ grammar: 'typescript', source: 'class C { m( { /* c */ }\n' },
		{ grammar: 'typescript', source: 'x = {a: /* c */ ,}\n' },
		{ grammar: 'python', source: 'def f(:  # c\n    if a\n        return 1\n  x = 2\n' },
		{ grammar: 'go', source: 'package p\n\n// c\nfunc f( {\n\tx := \n\tg(1\n}\n' },
		{ grammar: 'java', source: 'class C {\n    // c\n    void m( {\n        int x = ;\n    }\n}\n' },
		{ grammar: 'csharp', source: 'class C {\n    // c\n    void M( {\n        int x = ;\n    }\n}\n' },
		{ grammar: 'regex', source: '(a|[b-' },
		{ grammar: 'scm', source: '(a ; c\n (b)' }
	];

	it.each(MALFORMED)('$grammar: no comment and no ERROR is an item of a query of $source', async ({ grammar, source }) => {
		for (const nodeStorage of STORAGES) {
			const engine = await engineOf(grammar, nodeStorage);
			const root = engine.parse(source) as unknown as Queried;
			const items = [...root.$query().$descendants, ...[root, ...root.$query().$descendants].filter(queried).flatMap((node) => [...node.$query().$children])];
			const kinds = items.map((item) => engine.trivia.kindName(typeof item === 'number' ? item : (item as Node).$type) ?? '');
			expect(kinds.filter((kind) => kind === 'ERROR' || kind.includes('comment')), nodeStorage).toEqual([]);
		}
	});
});
