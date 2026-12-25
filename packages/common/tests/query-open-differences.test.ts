import { afterAll, describe, expect, it } from 'vitest';
import type { QueryPlan } from '@sittir/types';
import python from '@sittir/python';
import rust from '@sittir/rust';
import typescript from '@sittir/typescript';
import { hooks as rustHooks } from '../../rust/src/api.ts';
import { hooks as typescriptHooks } from '../../typescript/src/api.ts';
import { createEngine } from '../src/create-engine.ts';
import { routeReadOf } from '../src/record-view.ts';
import { Delimiter, nodeAddressOf, treeOf } from '../src/utils.ts';
import { conditionReads, readRowsOf, type ReadRows } from './support/probed.ts';
import { slotSubjects } from './support/slot-subjects.ts';

const [rustRows, typescriptRows] = [readRowsOf('rust', rustHooks.querySlots), readRowsOf('typescript', typescriptHooks.querySlots)];

// The cases where the native evaluator and the JavaScript one answer a plan
// differently today, and where a slot's view differs from the plans over the
// slot. Each test states today's answers, so the change that settles a case
// fails here and moves it to the results all must meet.

type Walked = { $query(): { readonly $descendants: { ofType(kind: number): Iterable<{ readonly $type: number }> } } };

const firstOf = (root: unknown, kind: number): { readonly $type: number } => {
	const [node] = (root as Walked).$query().$descendants.ofType(kind);
	return node!;
};

const answersOf = (rows: ReadRows, node: { readonly $type: number }, plan: QueryPlan) => ({
	native: treeOf(node)!.query!.planHolds([nodeAddressOf(node as never)!], plan, routeReadOf(node))[0],
	javascript: conditionReads(rows, node, { up: 0, via: [], plan })
});

describe.each(['arena', 'object'] as const)('where the evaluators still differ, in %s storage', async (nodeStorage) => {
	const rs = await createEngine(rust, { nodeStorage });
	const ts = await createEngine(typescript, { nodeStorage });
	const py = await createEngine(python, { nodeStorage });
	afterAll(() => {
		py.dispose();
		rs.dispose();
		ts.dispose();
	});

	it('a count of zero on a slot the kind does not have holds in JavaScript alone', () => {
		const node = firstOf(rs.parse('type T = (u8, A);\n'), rs.kinds.TupleTypeElements);
		const none: QueryPlan = { op: 'count', ...slotSubjects(rustHooks.querySlots)(rs.kinds.ArgumentsElements, 'items'), min: 0 };
		expect(answersOf(rustRows, node, none)).toEqual({ native: false, javascript: true });
	});

	it("a delimiter test on a node that wraps a list reads the list's flags in JavaScript alone", () => {
		const root = rs.parse('fn f() { g(1u8, 2,); }\n');
		const trailing: QueryPlan = { op: 'delimiter', delimiter: Delimiter.Trailing };
		expect(answersOf(rustRows, firstOf(root, rs.kinds.Arguments), trailing)).toEqual({ native: false, javascript: true });
		expect(answersOf(rustRows, firstOf(root, rs.kinds.ArgumentsElements), trailing), 'on the list itself both read them').toEqual({ native: true, javascript: true });
	});

	it('a unit of no width has its fixed text, except natively in object storage, where it is empty', () => {
		const node = firstOf(ts.parse('foo()\nbar();\n'), ts.kinds.ExpressionStatement);
		const terminator = slotSubjects(typescriptHooks.querySlots)(ts.kinds.ExpressionStatement, 'terminator');
		const empty = nodeStorage === 'object';
		expect(answersOf(typescriptRows, node, { op: 'eq', ...terminator, text: '\n' })).toEqual({ native: !empty, javascript: true });
		expect(answersOf(typescriptRows, node, { op: 'eq', ...terminator, text: '' })).toEqual({ native: empty, javascript: false });
	});

	it('a view of a repeated keyword gives its count, which a kind test on the view takes for a kind id', () => {
		const prefix = firstOf(py.parse('from ...a import b\n'), py.kinds.ImportPrefix) as unknown as { $query(): { readonly dots: Iterable<unknown> & { ofType(kind: number): Iterable<unknown> } } };
		const { dots } = prefix.$query();
		expect([...dots]).toEqual([3]);
		expect([...dots.ofType(3)]).toEqual([3]);
	});
});
