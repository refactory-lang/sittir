// What was read can be asked for its place in the file and for a snapshot. A
// part of a tree a builder or an edit made was read somewhere else, or before the
// edit, so it answers neither, as a built node, also where nobody changed it. A
// query it answers all the same.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { snapshotOf, spanOf } from '../src/utils.ts';
import rust from '../../rust/src/index.ts';

const SOURCE = '// top\nfn f( a: T ) {\n    let a = b; // x\n}\nfn g() {}\n';
const askedOf = (node: any): readonly string[] => ['$query', '$snapshot'].filter((member) => node[member] !== undefined);
const spansIn = (value: unknown): number => JSON.stringify(value).split('"span"').length - 1;

const PARTS: readonly (readonly [name: string, part: (rs: any, root: any) => any])[] = [
	['a part of a changed copy', (rs, root) => root.statements()[0].$with.name(rs.build.identifier('h')).body()],
	['a node a builder was given', (rs, root) => rs.build.sourceFile({ statements: [root.statements()[0]] }).statements()[0]],
	['a file with other statements', (_, root) => root.$with.statements(root.statements()[0]).statements()[0]],
	[
		'a statement beside one that was updated',
		(rs, root) => {
			root.statements()[1].$update((draft: any) => void (draft.name = rs.build.identifier('h')));
			return root.statements()[0];
		}
	]
];

describe.each(['object', 'arena'] as const)('a node of a tree that was read, in %s storage', async (nodeStorage) => {
	it('has a place in the file, a query and a snapshot', async () => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const [fn] = rs.parse(SOURCE).statements();
		expect(spanOf(fn)).toEqual({ start: 7, end: 43 });
		expect(askedOf(fn)).toEqual(['$query', '$snapshot']);
		expect(Array.from(rs.query(fn).$descendants).length).toBeGreaterThan(3);
		expect(spansIn(fn.$snapshot())).toBeGreaterThan(3);
		expect(rs.diagnostics.renderTemplates(fn)).toContain('fn f(a: T) {\n    let a = b; // x\n}');
	});

	it.each(PARTS)('has the query alone as %s, and prints as it was written', async (_, part) => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const root = rs.parse(SOURCE);
		const kept = part(rs, root);
		expect(spanOf(kept)).toBeUndefined();
		expect(askedOf(kept)).toEqual(['$query']);
		const kindsUnder = (node: any): readonly number[] => Array.from(rs.query(node).$descendants, (hit: any) => (typeof hit === 'number' ? hit : hit.$type));
		const [fn] = rs.parse(SOURCE).statements();
		expect(kindsUnder(kept)).toEqual(kindsUnder(kept.$type === fn.$type ? fn : fn.body()));
		expect(() => rs.diagnostics.renderTemplates(kept)).toThrow(/as a read gave it/);
		expect(spansIn(snapshotOf(kept))).toBe(0);
		expect(SOURCE).toContain(String(kept));
	});

	it('answers as before beside a changed copy of it', async () => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const [fn] = rs.parse(SOURCE).statements();
		const before = JSON.stringify(fn.$snapshot());
		fn.$with.name(rs.build.identifier('h'));
		rs.build.block({ statements: [fn] });
		expect([spanOf(fn), JSON.stringify(fn.$snapshot())]).toEqual([{ start: 7, end: 43 }, before]);
	});
});
