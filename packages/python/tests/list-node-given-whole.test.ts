import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { Delimiter } from '@semmetree/common/utils';
import python from '../src/index.ts';

const engines = await Promise.all(
	(['object', 'arena'] as const)
		.flatMap((nodeStorage) => (['compileTimeOnly', 'runtime'] as const).map((verifyStructure) => ({ nodeStorage, verifyStructure })))
		.map(async (options) => ({ ...options, engine: await sharedEngine(() => createEngine(python, { ...options, api: 'strict' })) }))
);

describe.each(engines)('a list node given where its items go ($nodeStorage storage, $verifyStructure)', ({ engine: py }) => {
	const id = (text: string) => py.build.identifier(text);
	const list = py.build.parametersElements({ delimiter: Delimiter.Trailing }, id('a'), id('b'));
	const read = (source: string) => py.parse(source).$query().$descendants.ofType(py.kinds.Lambda).at(0)!;

	it('is the list the setter puts in, with its options, where the slot was empty and where it was filled', () => {
		const sets = [
			py.build.lambda({ body: id('c') }).$with.parameters(list),
			py.build.lambda({ parameters: [id('x')], body: id('c') }).$with.parameters(list),
			read('f = lambda: c\n').$with.parameters(list),
			read('f = lambda x: c\n').$with.parameters(list)
		];
		for (const set of sets) {
			expect(set.parameters()).toHaveLength(2);
			expect(String(set)).toBe('lambda a, b,: c');
		}
	});

	it('is the list a strict builder puts in, with its options', () => {
		expect(String(py.build.lambda({ parameters: list, body: id('c') }))).toBe('lambda a, b,: c');
	});
});
