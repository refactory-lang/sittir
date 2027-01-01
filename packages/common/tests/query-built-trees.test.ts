import { describe, expect, it, vi } from 'vitest';
import python from '@semmetree/python';
import typescript from '@semmetree/typescript';
import { sharedEngine } from '@semmetree/common/testing';
import { createEngine } from '../src/create-engine.ts';
import { treeOf } from '../src/tree-token.ts';
import { handleOf } from '../src/engine-scope.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** An expected hit: its kind, the text of a leaf, and the hits below it. */
interface Hit {
	readonly kind: string;
	readonly text?: string;
	readonly below: readonly Hit[];
}

const node = (kind: string, ...below: readonly Hit[]): Hit => ({ kind, below });
const leaf = (kind: string, text: string): Hit => ({ kind, text, below: [] });
const word = (kind: string): Hit => ({ kind, below: [] });
const id = (text: string): Hit => leaf('Identifier', text);
const one = leaf('IntegerDecimalPlain', '1');
const args = (...items: readonly Hit[]): Hit => node('ArgumentList', node('ArgumentListElements', ...items));
const call = (callee: Hit, ...items: readonly Hit[]): Hit => node('Call', callee, args(...items));
const line = (statement: Hit): Hit => node('SimpleStatements', node('SimpleStatementsElements', statement));
const expression = (value: Hit): Hit => line(node('ExpressionStatement', value));

const lineOf = ({ kind, text }: Hit): string => (text === undefined ? kind : `${kind} ${text}`);
const everyHit = (hits: readonly Hit[]): readonly Hit[] => hits.flatMap((hit) => [hit, ...everyHit(hit.below)]);

interface Case {
	readonly name: string;
	/** Makes the tree, or the part of one, that is searched. */
	readonly made: (engine: any) => any;
	/** What it prints, and the kind of the first node of that code that stands for it where it is no whole file. */
	readonly code: string;
	readonly part?: string;
	readonly hits: readonly Hit[];
}

const TWO_CALLS = 'f(a, b)\ng(c)\n';
const nth = (engine: any, root: any, kind: string, index = 0): any => [...root.$query().$descendants.ofType(engine.kinds[kind])][index];

const CASES: readonly Case[] = [
	{
		name: 'a tree made by builders',
		made: ({ build }) => build.call({ callee: 'f', arguments: ['a', build.notOperator('b')] }),
		code: 'f(a, not b)\n',
		part: 'Call',
		hits: [id('f'), args(id('a'), node('NotOperator', id('b')))]
	},
	{
		name: 'the copy $with returns',
		made: (engine) => nth(engine, engine.parse(TWO_CALLS), 'Call').$with.callee(engine.build.identifier('h')),
		code: 'h(a, b)\n',
		part: 'Call',
		hits: [id('h'), args(id('a'), id('b'))]
	},
	{
		name: 'the copy $withEdits returns',
		made: (engine) => nth(engine, engine.parse(TWO_CALLS), 'Call').$withEdits((draft: any) => void (draft.arguments = ['z'])),
		code: 'f(z)\n',
		part: 'Call',
		hits: [id('f'), args(id('z'))]
	},
	{
		name: 'a tree edited at its root, an untouched part moved',
		made: (engine) => {
			const root = engine.parse(TWO_CALLS);
			const [first, second] = root.statements();
			root.$update((draft: any) => void (draft.statements = [second, first]));
			return root;
		},
		code: 'g(c)\nf(a, b)\n',
		hits: [expression(call(id('g'), id('c'))), expression(call(id('f'), id('a'), id('b')))]
	},
	{
		name: 'a tree edited in its deepest node',
		made: (engine) => {
			const root = engine.parse(TWO_CALLS);
			nth(engine, root, 'Identifier', 1).$update((draft: any) => void (draft.text = 'z'));
			return root;
		},
		code: 'f(z, b)\ng(c)\n',
		hits: [expression(call(id('f'), id('z'), id('b'))), expression(call(id('g'), id('c')))]
	},
	{
		name: 'two edits in one list',
		made: (engine) => {
			const root = engine.parse(TWO_CALLS);
			nth(engine, root, 'Call').$update((draft: any) => {
				draft.arguments[0] = 'y';
				draft.arguments[1] = 'z';
			});
			return root;
		},
		code: 'f(y, z)\ng(c)\n',
		hits: [expression(call(id('f'), id('y'), id('z'))), expression(call(id('g'), id('c')))]
	},
	{
		name: 'a word held as its kind, and a flag, which is no hit',
		made: (engine) => {
			const root = engine.parse('async def f(a, b=1): pass\n');
			nth(engine, root, 'FunctionDefinition').$update((draft: any) => void (draft.name = 'h'));
			return root;
		},
		code: 'async def h(a, b=1): pass\n',
		hits: [
			node(
				'FunctionDefinition',
				id('h'),
				node('Parameters', node('ParametersElements', id('a'), node('DefaultParameter', id('b'), one))),
				node('SuiteInline', node('SimpleStatementsElements', word('PassStatement')))
			)
		]
	},
	{
		name: 'a keyword that is repeated, which is no hit',
		made: (engine) => {
			const root = engine.parse('from ...a import b\n');
			nth(engine, root, 'Identifier').$update((draft: any) => void (draft.text = 'z'));
			return root;
		},
		code: 'from ...z import b\n',
		hits: [line(node('ImportFromStatement', node('RelativeImport', word('ImportPrefix'), node('DottedName', id('z'))), node('ImportList', node('DottedName', id('b')))))]
	}
];

const FUNCTIONS = 'async def f(a, b=1): pass\ndef k(): pass\ndef m(c): pass\n';
const CALLEES = 'self.run(a)\nother.run(a, b)\nself.stop()\n';

/** A condition on the functions or the calls of an edited tree, and the names of those it selects. */
const FUNCTION_CONDITIONS: readonly (readonly [string, (f: any) => unknown, string])[] = [
	['eq on the changed text', (f) => f.name.eq('h'), 'h'],
	['eq on the text before the edit', (f) => f.name.eq('f'), ''],
	['match', (f) => f.name.match(/^[hk]$/), 'hk'],
	['a keyword that is there', (f) => f.async.eq(true), 'h'],
	['a keyword that is not', (f) => f.async.eq(false), 'km'],
	['is', (f) => f.is('async'), 'h'],
	['count eq', (f) => f.parameters.count().eq(2), 'h'],
	['count lt', (f) => f.parameters.count().lt(1), 'k'],
	['count lte', (f) => f.parameters.count().lte(1), 'km'],
	['count gt', (f) => f.parameters.count().gt(0), 'hm'],
	['count gte', (f) => f.parameters.count().gte(2), 'h'],
	['at', (f) => f.parameters.at(0).eq('c'), 'm'],
	['at from the end', (f) => f.parameters.at(-1).match(/=/), 'h'],
	['at past the end', (f) => f.parameters.at(2).match(/./), ''],
	['some item', (f) => f.parameters.some(), 'hm'],
	['some item for which a condition holds', (f) => f.parameters.some((p: any) => p.name.eq('b')), 'h'],
	['and', (f) => f.async.eq(true).and(f.parameters.some()), 'h'],
	['or', (f) => f.async.eq(true).or(f.name.eq('k')), 'hk'],
	['not', (f) => f.parameters.some().not(), 'k']
];

describe.each(['object', 'arena'] as const)('a query on code that was built or changed, in %s storage', async (nodeStorage) => {
	const py: any = await sharedEngine(() => createEngine(python, { nodeStorage }));
	const ts: any = await sharedEngine(() => createEngine(typescript, { nodeStorage }));
	const names = new Map<number, string>(Object.entries(py.kinds as Record<string, number>).map(([name, kind]) => [kind, name]));

	const hitOf = (hit: any): string => {
		if (typeof hit === 'number') return names.get(hit)!;
		const kind = names.get(hit.$type)!;
		return typeof hit.$text === 'function' && kind !== 'ImportPrefix' ? `${kind} ${hit.$text()}` : kind;
	};
	const linesOf = (hits: Iterable<unknown>): readonly string[] => Array.from(hits, hitOf);

	const compare = (tree: any, hits: readonly Hit[]): void => {
		const every = everyHit(hits);
		const facet = tree.$query();
		expect(linesOf(facet.$children)).toEqual(hits.map(lineOf));
		expect(linesOf(facet.$descendants)).toEqual(every.map(lineOf));
		for (const kind of new Set(every.map((hit) => hit.kind))) {
			expect(linesOf(facet.$descendants.ofType(py.kinds[kind]))).toEqual(every.filter((hit) => hit.kind === kind).map(lineOf));
		}
		[...facet.$descendants].forEach((hit: any, i) => {
			if (typeof hit === 'object' && typeof hit.$query === 'function') expect(linesOf(hit.$query().$children)).toEqual(every[i]!.below.map(lineOf));
			else expect(every[i]!.below).toEqual([]);
		});
	};

	describe.each(CASES)('$name', ({ made, code, part, hits }) => {
		it('prints the code whose hits are written down, and that code, parsed, has them', () => {
			expect(String(made(py).$render()).trim()).toBe(code.trim());
			const root = py.parse(code);
			compare(part === undefined ? root : nth(py, root, part), hits);
		});

		it('has the hits written down', () => compare(made(py), hits));
	});

	/** Each view is asked of the edited tree and of its code, parsed. */
	describe.each(['parsed', 'edited'] as const)('a view of a slot of %s code', (state) => {
		const treeOf = (engine: any, before: string, after: string, kind: string, edit: (draft: any) => void): any => {
			if (state === 'parsed') return engine.parse(after);
			const root = engine.parse(before);
			nth(engine, root, kind).$update(edit);
			expect(String(root.$render()).trim()).toBe(after.trim());
			return root;
		};

		it('holds the items of a changed list, and those of an untouched one', () => {
			const tree = treeOf(py, TWO_CALLS, 'f(z, b)\ng(c)\n', 'Call', (draft) => void (draft.arguments[0] = 'z'));
			const [first, second] = tree.$query().$descendants.ofType(py.kinds.ArgumentList);
			expect(linesOf(first.$query().arguments)).toEqual(['Identifier z', 'Identifier b']);
			expect(linesOf(second.$query().arguments)).toEqual(['Identifier c']);
		});

		it('holds a hole as null, which is no child', () => {
			const tree = treeOf(ts, 'x = [a, , b];\n', 'x = [z, , b];\n', 'Array', (draft) => void (draft.elements[0] = 'z'));
			const [list] = tree.$query().$descendants.ofType(ts.kinds.Array);
			expect(Array.from(list.$query().elements, (item: any) => item?.$text() ?? null)).toEqual(['z', null, 'b']);
			expect(Array.from(list.$query().$descendants.ofType(ts.kinds.Identifier), (item: any) => item.$text())).toEqual(['z', 'b']);
		});

		it('holds a repeated keyword as often as it stands there', () => {
			const tree = treeOf(py, 'from ...a import b\n', 'from ...z import b\n', 'Identifier', (draft) => void (draft.text = 'z'));
			const [prefix] = tree.$query().$descendants.ofType(py.kinds.ImportPrefix);
			expect([...prefix.$query().dots]).toEqual([py.kinds.Dot, py.kinds.Dot, py.kinds.Dot]);
		});
	});

	it('a leaf that was built has nothing below it', () => {
		const facet = py.query(py.build.identifier('a'));
		expect([...facet.$children]).toEqual([]);
		expect([...facet.$descendants]).toEqual([]);
	});

	describe('a recorded condition', () => {
		const changed = () => {
			const root = py.parse(FUNCTIONS);
			nth(py, root, 'FunctionDefinition').$update((draft: any) => void (draft.name = 'h'));
			return root;
		};
		const selected = (root: any, where: (f: any) => unknown): string =>
			[...root.$query().$descendants.ofType(py.kinds.FunctionDefinition).where(where)].map((f: any) => f.name().$text()).join('');

		it.each(FUNCTION_CONDITIONS)('%s selects the functions written down from parsed code', (_name, where, names) => {
			expect(selected(py.parse(FUNCTIONS.replace('def f', 'def h')), where)).toBe(names);
		});

		it.each(FUNCTION_CONDITIONS)('%s selects the same from a changed function and untouched ones', (_name, where, names) => {
			expect(selected(changed(), where)).toBe(names);
		});

		it.each(['parsed', 'edited'])('tests the text of a node that has parts, in %s code', (state) => {
			const root = py.parse(state === 'parsed' ? CALLEES.replace('run', 'go') : CALLEES);
			if (state === 'edited') nth(py, root, 'Attribute').$update((draft: any) => void (draft.property = 'go'));
			const calls = root.$query().$descendants.ofType(py.kinds.Call);
			const callees = (where: (c: any) => unknown): readonly string[] => Array.from(calls.where(where), (c: any) => String(c.callee().$render()));
			expect(callees((c) => c.callee.match(/^self\./))).toEqual(['self.go', 'self.stop']);
			expect(callees((c) => c.callee.eq('self.go'))).toEqual(['self.go']);
			expect(callees((c) => c.callee.eq('self.run'))).toEqual([]);
		});
	});

	describe('a tree with one changed function', () => {
		const changed = () => {
			const root = py.parse(`${FUNCTIONS}k(x)\nm(1, k(y))\n`);
			nth(py, root, 'FunctionDefinition').$update((draft: any) => void (draft.name = 'h'));
			return root;
		};
		const callsOf = (root: any): any => root.$query().$descendants.ofType(py.kinds.Call);
		const isK = (c: any): unknown => c.callee.eq('k');

		it('is asked a condition after a step that is not handed to the native search', () => {
			expect(Array.from(callsOf(changed()).slice(0).where(isK), String)).toEqual(['k(x)', 'k(y)']);
			expect(Array.from(changed().$query().$descendants.slice(1).ofType(py.kinds.Call).where(isK), String)).toEqual(['k(x)', 'k(y)']);
			expect(Array.from(callsOf(changed()).filter(() => true).where(isK), String)).toEqual(['k(x)', 'k(y)']);
		});

		it('changes at a hit alone, in a part that stood as it was read and in one a builder made', () => {
			const root = changed();
			callsOf(root).where(isK).at(1).$update((draft: any) => void (draft.callee = 'q'));
			expect(String(root)).toBe(`${FUNCTIONS.replace('def f', 'def h')}k(x)\nm(1, q(y))\n`);
			const built = py.build.call({ callee: 'f', arguments: ['a', 'b'] });
			[...built.$query().$descendants.ofType(py.kinds.Identifier)][1].$update((draft: any) => void (draft.text = 'z'));
			expect(String(built)).toBe('f(z, b)');
		});

		it('ends a query when it is updated, and not when a copy is made or an edit fails', () => {
			const root = changed();
			const names = root.$query().$descendants.ofType(py.kinds.Identifier)[Symbol.iterator]();
			expect(names.next().value.$text()).toBe('h');
			root.$with.statements();
			root.$withEdits((draft: any) => void draft.statements.pop());
			expect(() => root.$update(() => { throw new Error('no'); })).toThrow('no');
			expect(names.next().value.$text()).toBe('a');
			root.$update((draft: any) => void draft.statements.pop());
			expect(() => names.next()).toThrow('before an edit changed its tree');
		});

		it('prints a node to test its text only where it was changed and has parts', () => {
			const root = changed();
			nth(py, root, 'Call').$update((draft: any) => void (draft.arguments = ['z']));
			const handle = handleOf(root) as { current: any };
			const engine = handle.current;
			const print = vi.fn((node: unknown) => engine.render(node));
			const printsOf = (kind: string, where: (c: any) => unknown): number => {
				print.mockClear();
				const view = root.$query().$descendants.ofType(py.kinds[kind]).where(where);
				handle.current = Object.create(engine, { render: { value: print } });
				try {
					Array.from(view);
				} finally {
					handle.current = engine;
				}
				return print.mock.calls.length;
			};
			expect(printsOf('FunctionDefinition', (f) => f.name.eq('h').and(f.async.eq(true)).and(f.parameters.count().eq(2)))).toBe(0);
			expect(printsOf('ExpressionStatement', (e) => e.content.match(/^k/))).toBe(1);
		});

		it('stops at the first hit without searching the parts after it', () => {
			const root = changed();
			const { query } = (nodeStorage === 'arena' ? root.$tree : treeOf(root.statements()[1]))!;
			const search = vi.spyOn(query, 'descendantsOfEach');
			try {
				expect(root.$query().$descendants.ofType(py.kinds.FunctionDefinition).find().name().$text()).toBe('h');
				expect(search).not.toHaveBeenCalled();
				expect(Array.from(root.$query().$descendants.ofType(py.kinds.FunctionDefinition))).toHaveLength(3);
				expect(search).toHaveBeenCalled();
			} finally {
				search.mockRestore();
			}
		});
	});
});
