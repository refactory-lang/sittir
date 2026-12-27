import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import { writeUnitSides } from '@sittir/common/utils';
import rust from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a keyword at the edge of a list item (%s storage)', async (nodeStorage) => {
	const rs = await sharedEngine(() => createEngine(rust, { nodeStorage }));
	const first = <T>(found: T | undefined): T => {
		if (found === undefined) throw new Error('expected a node of the kind asked for');
		return found;
	};
	const typeArguments = (source: string) => first(rs.parse(source).$query().$descendants.ofType(rs.kinds.TypeArguments).at(0));

	it.each([
		['after', 'type A = Vec<u8 /* bits */>;\n', '<u8 /* bits */, T>'],
		['before', 'type A = Vec</* bits */ u8>;\n', '</* bits */ u8, T>'],
		['after, and before a comma that ends the list,', 'type A = Vec<u8 /* bits */,>;\n', '<u8 /* bits */, T,>']
	])('keeps the comment %s in a list with one item more', (_, source, expected) => {
		const list = typeArguments(source);
		expect(list.$with.elements([...list.elements()!, rs.build.identifier('T')]).$render()).toBe(expected);
	});

	it('keeps a parse error before it, as the item reads and in the rebuilt list', () => {
		const list = typeArguments('type A = Vec<$ u8>;\n');
		expect(list.$with.elements([...list.elements()!]).$render()).toBe('<$ u8>');
		const parameter = first(rs.parse('fn f(: u8, b: i32) {}\n').$query().$descendants.ofType(rs.kinds.AttributedParameter).at(0));
		expect(parameter.$render()).toBe(': u8');
	});

	it('keeps the comment of a field and of an argument put back in their lists', () => {
		const fields = first(rs.parse('struct S(pub u8 /* c */, T);\n').$query().$descendants.ofType(rs.kinds.OrderedFieldDeclarationList).at(0));
		expect(fields.$with.elements([...fields.elements()!]).$render()).toBe('(pub u8 /* c */, T)');
		const args = first(rs.parse('fn f() { g(true /* c */); }\n').$query().$descendants.ofType(rs.kinds.Arguments).at(0));
		expect(args.$with.elements([...args.elements()!]).$render()).toBe('(true /* c */)');
	});

	it.each([
		['trailing', 'type A = Vec<u8 /* old */>;\n', 'u8 /* new */'],
		['trailing', 'type A = Vec<u8>;\n', 'u8 /* new */'],
		['leading', 'type A = Vec</* old */ u8>;\n', '/* new */ u8']
	] as const)('renders a %s comment written to it once, over %j', (side, source, expected) => {
		const root = rs.parse(source);
		const item = first(root.$query().$descendants.ofType(rs.kinds.TypeArgument).at(0));
		writeUnitSides(item, [{ slot: '_content', item: 0, [side]: [rs.build.blockComment(' new ')] }]);
		expect(item.$render()).toBe(expected);
		expect(String(root.$render()).match(/new/g)).toHaveLength(1);
		expect(String(root.$render())).not.toContain('old');
	});
});
