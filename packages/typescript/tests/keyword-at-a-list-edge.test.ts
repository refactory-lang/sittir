import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import { writeUnitSides } from '@sittir/common/utils';
import typescript from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a keyword at the edge of a list of types (%s storage)', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(typescript, { nodeStorage }));
	const typesIn = (source: string) => {
		const root = engine.parse(source);
		const types = root.$query().$descendants.ofType(engine.kinds.Types).at(0);
		if (types === undefined) throw new Error('expected a list of types');
		return { root, types };
	};

	it.each([
		['let x: A<string, number /* c */>;\n', 'string, number /* c */'],
		['let x: A</* c */ number>;\n', '/* c */ number'],
		['let x: A<number /* c */,>;\n', 'number /* c */,']
	])('renders its comment with the list alone, from %j', (source, expected) => {
		expect(typesIn(source).types.$render()).toBe(expected);
	});

	it('renders a comment written in place of the parsed one once', () => {
		const { root, types } = typesIn('let x: A<string, number /* old */>;\n');
		writeUnitSides(types, [{ slot: '_item', item: 1, trailing: [engine.build.comment.block(' new ')] }]);
		expect(types.$render()).toBe('string, number /* new */');
		expect(root.$render()).toBe('let x: A<string, number /* new */>;\n');
	});
});
