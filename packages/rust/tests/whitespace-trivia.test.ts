import { describe, expect, it } from 'vitest';
import type { NodeCoordinate } from '@sittir/types';
import { createEngine } from '@sittir/common';
import { decodeIndex, isCoordinate, readNode, type TreeHandle } from '../../common/src/read.ts';
import rust from '../src/index.ts';

const rs = await createEngine(rust);
const objects = await createEngine(rust, { nodeStorage: 'object' });
const { Blankline: blankline, Newline: newline } = rs.kinds;

const itemsIn = (engine: typeof rs, root: ReturnType<typeof rs.parse>) => {
	const item = root.statements()[0];
	if (item === undefined || !engine.is.functionItem(item)) throw new Error('expected a function item');
	return [...item.body().statements()].filter((statement) => engine.is.expressionStatement(statement));
};
const statementsOf = (source: string, deep = false, engine = rs) => itemsIn(engine, engine.parse(source, { depth: deep ? Infinity : 1 }));

describe('a read node carries the whitespace beside a comment it owns, and the blank line that sets a list item apart, as whitespace trivia, and no other', () => {
	it('holds the blank line between two statements on the first one\'s trailing side, and nothing on the second\'s leading side: an item owns the blank line after it (once the second\'s leading side held it)', () => {
		const [a, b] = statementsOf('fn f() {\n    a;\n\n    b;\n}\n');
		expect(a!.$trivia.leading()).toEqual([]);
		expect(a!.$trivia.trailing()).toEqual([blankline]);
		expect(b!.$trivia.leading()).toEqual([]);
	});

	it('gives the last statement nothing for the line break the options write before the closing brace', () => {
		const [, b] = statementsOf('fn f() {\n    a;\n\n    b;\n}\n');
		expect(b!.$trivia.trailing()).toEqual([]);
	});

	it('leaves the blank line before a comment an item owns on the item before, and nothing for the break the line comment ends with: an item owns the blank line after it (once the commented item\'s leading side held [blank line, comment])', () => {
		const [a, b] = statementsOf('fn f() {\n    a;\n\n    // note\n    b;\n}\n');
		expect(a!.$trivia.trailing()).toEqual([blankline]);
		const leading = b!.$trivia.leading();
		expect(leading.map((entry: unknown) => (typeof entry === 'number' ? entry : 'comment'))).toEqual(['comment']);
	});

	it('gives a node that starts where its parent starts nothing', () => {
		const [a] = statementsOf('fn f() {\n    a;\n}\n');
		const expression = a!.content();
		expect(typeof expression === 'object' ? expression.$trivia.leading() : []).toEqual([]);
	});

	it('holds nothing for a gap on one line where the options break the line', () => {
		const [, b] = statementsOf('fn f() { a; b; }\n');
		expect(b!.$trivia.leading()).toEqual([]);
	});

	it('reads the same from a tree read whole as from one read a level at a time', () => {
		const [a, b] = statementsOf('fn f() {\n    a;\n\n    b;\n}\n', true);
		expect(a!.$trivia.leading()).toEqual([]);
		expect(a!.$trivia.trailing()).toEqual([blankline]);
		expect(b!.$trivia.leading()).toEqual([]);
		expect(b!.$trivia.trailing()).toEqual([]);
	});

	it('renders an untouched item as its bytes, and the gap between items as the larger of the options\' and the blank lines the source set it apart with, when its parent is rebuilt', () => {
		const root = rs.parse('fn f() {\n    a;\n\n    b;\n}\n\n\nfn g() {}\n');
		const [f, g] = [...root.statements()];
		if (f === undefined || g === undefined) throw new Error('expected two function items');
		expect(root.$with.statements(f, g).$render()).toBe('fn f() {\n    a;\n\n    b;\n}\n\n\nfn g() {}\n');
	});

	it.each([
		['arena', rs],
		['object', objects]
	] as const)('keeps what was written over what was read, in %s storage', (_storage, engine) => {
		const root = engine.parse('fn f() {\n    a;\n\n    b;\n}\n');
		itemsIn(engine, root)[1]!.$update((draft) => {
			draft.$trivia.with({ leading: [newline] });
		});
		const b = itemsIn(engine, root)[1]!;
		expect(b.$trivia.leading()).toEqual([newline]);
		expect(b.$trivia.trailing()).toEqual([]);
	});

	it('reads the trivia of a type name of a deep read', () => {
		const item = rs.parse('fn f(\n    x: Foo,\n) {}\n', { depth: Infinity }).statements()[0];
		if (item === undefined || !rs.is.functionItem(item)) throw new Error('expected a function item');
		const list = item.parameters();
		if (list === undefined || !('$type' in list) || !rs.is.parametersElements(list)) throw new Error('not an ordinary list');
		const parameter = list[0];
		if (parameter === undefined || typeof parameter === 'number' || !rs.is.parameter(parameter)) throw new Error('expected a parameter');
		const type = parameter.type();
		if (typeof type === 'number' || type.$type !== rs.kinds.Identifier) throw new Error('expected an identifier');
		expect(type.$trivia.leading()).toEqual([]);
	});

	it('finds every node of a deep read by its coordinate, a zero-width comment content included', () => {
		const source = '\n//!\n\n/*!*/\n\n//\n\n///\nlet x;\n';
		const { root, tree: read } = objects.diagnostics.parseAndRead(source, { depth: Infinity });
		const tree: TreeHandle = read;
		const coordinates: NodeCoordinate[] = [];
		const visit = (value: unknown): void => {
			if (Array.isArray(value)) return value.forEach(visit);
			if (value === null || typeof value !== 'object') return;
			if (isCoordinate(value)) {
				coordinates.push(value);
				return;
			}
			const node = value as Record<string, unknown>;
			for (const key of Object.keys(node)) if (key.startsWith('_')) visit(node[key]);
			const at = (node.$_layout as { at?: NodeCoordinate } | undefined)?.at;
			if (at === undefined) return;
			coordinates.push(at);
			for (const side of ['leading', 'trailing'] as const) {
				for (const entry of tree.triviaSide?.(decodeIndex(at.$treeHandle), side) ?? []) if (isCoordinate(entry)) visit(readNode(tree, entry, Infinity));
			}
		};
		visit(root);
		expect(coordinates.some(({ $span }) => $span.start === $span.end)).toBe(true);
	});
});
