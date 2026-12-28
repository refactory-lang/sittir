import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getActiveBackend } from '../../rust/src/backend.ts';
import rust from '../../rust/src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const flat = (node: unknown): string => String(node).replace(/\s+/g, ' ').trim();
const source = 'fn a(x: X) {}\n// b\nfn b() { c(1); }\nfn d() {}\n';

function addon() {
	const status = getActiveBackend();
	if (status.name !== 'native') throw new Error(status.reason);
	return status.native;
}

describe('a copy of parsed nodes, in object storage', () => {
	let engine: any;
	let root: any;
	const reads = vi.spyOn(addon(), 'read');
	beforeEach(async () => {
		engine = await rust.createEngine({ nodeStorage: 'object' });
		root = engine.parse(source);
	});
	afterEach(() => engine.dispose());
	afterAll(() => reads.mockRestore());

	const listed = (file: any): any => file.$with.statements(...file.statements());

	it('reads without a native call what was read through the nodes it was made of', () => {
		root.statements()[1].body().statements();
		reads.mockClear();
		const copy = listed(root);
		expect(copy.statements().map(flat)).toEqual(root.statements().map(flat));
		expect(copy.statements()[1].body().statements().map(flat)).toEqual(['c(1);']);
		expect(reads).not.toHaveBeenCalled();
	});

	it('reads the rest from the parsed tree', () => {
		const copy = listed(root);
		reads.mockClear();
		expect(copy.statements()[1].body().statements().map(flat)).toEqual(['c(1);']);
		expect(reads).toHaveBeenCalled();
	});

	it('carries what was read through a copy of a copy that nothing read', () => {
		const items = root.statements();
		const copy = root.$with.statements(...items);
		const next = copy.$with.statements(...items, items[0]);
		reads.mockClear();
		expect(next.statements().map(flat)).toEqual([...items, items[0]].map(flat));
		expect(reads).not.toHaveBeenCalled();
	});

	it('has nodes of its own', () => {
		const copy = listed(root);
		const [was, now] = [root.statements()[0], copy.statements()[0]];
		expect([was.$equals(now), now.$equals(was)]).toEqual([false, false]);
		now.$update((draft: any) => void (draft.name = 'z'));
		expect([root, copy].map((file) => flat(file.statements()[0]))).toEqual(['fn a(x: X) {}', 'fn z(x: X) {}']);
	});

	it('gives the two places of one item nodes of their own', () => {
		const [item] = root.statements();
		const copy = root.$with.statements(item, item);
		const [first, second] = copy.statements();
		expect(first.$equals(second)).toBe(false);
		first.$update((draft: any) => void (draft.name = 'z'));
		expect(copy.statements().map(flat)).toEqual(['fn z(x: X) {}', 'fn a(x: X) {}']);
	});

	it('is read after the tree it was made of was released', () => {
		root.statements();
		const copy = listed(root);
		engine.release(root);
		expect(copy.statements().map(flat)).toEqual(['fn a(x: X) {}', '// b fn b() { c(1); }', 'fn d() {}']);
	});

	it('is refused once its engine is disposed', () => {
		const copy = listed(root);
		engine.dispose();
		expect(() => copy.statements()).toThrow();
	});
});
