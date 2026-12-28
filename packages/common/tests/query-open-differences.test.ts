import { afterAll, describe, expect, it } from 'vitest';
import type { QueryPlan } from '@sittir/types';
import python from '@sittir/python';
import rust from '@sittir/rust';
import typescript from '@sittir/typescript';
import { hooks as pythonHooks } from '../../python/src/api.ts';
import { hooks as rustHooks } from '../../rust/src/api.ts';
import { hooks as typescriptHooks } from '../../typescript/src/api.ts';
import { createEngine } from '../src/create-engine.ts';
import { Delimiter, nodeAddressOf, treeOf } from '../src/utils.ts';
import { conditionReads, readRowsOf, type ReadRows } from './support/probed.ts';
import { slotSubjects } from './support/slot-subjects.ts';

const [pythonRows, rustRows, typescriptRows] = [readRowsOf('python', pythonHooks.querySlots), readRowsOf('rust', rustHooks.querySlots), readRowsOf('typescript', typescriptHooks.querySlots)];

// The cases where the native evaluator and the JavaScript one answer a plan
// differently today, and the one where both differ from the slot's getter. Each test states today's answers, so the change that
// settles a case fails here and moves it to the results all must meet.

type Walked = { $query(): { readonly $descendants: { ofType(kind: number): Iterable<{ readonly $type: number }> } } };

const firstOf = (root: unknown, kind: number): { readonly $type: number } => {
	const [node] = (root as Walked).$query().$descendants.ofType(kind);
	return node!;
};

const answersOf = (rows: ReadRows, node: { readonly $type: number }, plan: QueryPlan) => ({
	native: treeOf(node)!.query!.planHolds([nodeAddressOf(node as never)!], plan)[0],
	javascript: conditionReads(rows, node, { up: 0, via: [], plan })
});

describe.each(['arena', 'object'] as const)('where the evaluators still differ, in %s storage', async (nodeStorage) => {
	const py = await createEngine(python, { nodeStorage });
	const rs = await createEngine(rust, { nodeStorage });
	const ts = await createEngine(typescript, { nodeStorage });
	afterAll(() => {
		py.dispose();
		rs.dispose();
		ts.dispose();
	});

	// No condition a caller can record reaches this one: the generator alone writes a delimiter test, and always on the list
	// itself or through a step to it. Bindings that ask it of a wrapper are where the generator has to refuse it, or step to the list.
	it("a delimiter test on a node that wraps a list reads the list's flags in JavaScript alone", () => {
		const root = rs.parse('fn f() { g(1u8, 2,); }\n');
		const trailing: QueryPlan = { op: 'delimiter', delimiter: Delimiter.Trailing };
		expect(answersOf(rustRows, firstOf(root, rs.kinds.Arguments), trailing)).toEqual({ native: false, javascript: true });
		expect(answersOf(rustRows, firstOf(root, rs.kinds.ArgumentsElements), trailing), 'on the list itself both read them').toEqual({ native: true, javascript: true });
	});

	it('a word the grammar spells in more than one way is read as written natively, and in JavaScript as the spelling its accessor returns', () => {
		const node = firstOf(py.parse("UR'a'\n"), py.kinds.StringStart);
		const prefix = slotSubjects(pythonHooks.querySlots)(py.kinds.StringStart, 'prefix');
		expect(answersOf(pythonRows, node, { op: 'eq', ...prefix, text: 'UR' })).toEqual({ native: true, javascript: false });
		expect(answersOf(pythonRows, node, { op: 'eq', ...prefix, text: 'ur' })).toEqual({ native: false, javascript: true });
	});

	it('a unit of no width has its fixed text, except natively in object storage, where it is empty', () => {
		const node = firstOf(ts.parse('foo()\nbar();\n'), ts.kinds.ExpressionStatement);
		const terminator = slotSubjects(typescriptHooks.querySlots)(ts.kinds.ExpressionStatement, 'terminator');
		const empty = nodeStorage === 'object';
		expect(answersOf(typescriptRows, node, { op: 'eq', ...terminator, text: '\n' })).toEqual({ native: !empty, javascript: true });
		expect(answersOf(typescriptRows, node, { op: 'eq', ...terminator, text: '' })).toEqual({ native: empty, javascript: false });
	});

	it("a hole in a list is an item of the getter's, and neither evaluator counts it", () => {
		const node = firstOf(ts.parse('[a, , b]\n'), ts.kinds.Array) as { readonly $type: number; elements(): readonly unknown[] };
		const elements = slotSubjects(typescriptHooks.querySlots)(ts.kinds.Array, 'elements');
		expect(node.elements()).toHaveLength(3);
		expect(node.elements()[1]).toBeNull();
		expect(answersOf(typescriptRows, node, { op: 'count', min: 3, below: 4, ...elements })).toEqual({ native: false, javascript: false });
		expect(answersOf(typescriptRows, node, { op: 'count', min: 2, below: 3, ...elements })).toEqual({ native: true, javascript: true });
		expect(answersOf(typescriptRows, node, { op: 'eq', at: 1, ...elements, text: 'b' })).toEqual({ native: true, javascript: true });
	});
});
