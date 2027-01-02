import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { editedRender } from '../../common/tests/support/edited-render.ts';
import python from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(python, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(python, { nodeStorage: 'object' }))
};

describe.each(Object.keys(engines) as (keyof typeof engines)[])('a block edged by zero-width indent, dedent and newline tokens keeps the source\'s gaps when the code in it or around it is edited (%s storage)', (storage) => {
	it.each([
		['if x:\n    a\nelse:\n    b\n', 'x'],
		['if x:\n    a\nelse:\n    b\n', 'a'],
		['@d\ndef f(): pass\n', 'd'],
		['while x: pass\nelse: y\n', 'x'],
		['class C:\n    a = 1\nb = 2\n', 'C'],
		['def f():\n    a\n    b\nx = 1\n', 'f'],
		['def f():\n    a\n    b\nx = 1\n', 'a']
	])('%j, edited at %j', (source, text) => {
		expect(editedRender(engines[storage], source, text)).toBe(source);
	});

	it.each([
		['class C:\n    a = 1\nb = 2\n', 'class C:\n    a = 1\n\n\nb = 2\nz\n'],
		['def f():\n    a\n    b\nx = 1\n', 'def f():\n    a\n    b\n\n\nx = 1\nz\n']
	])('%j keeps the gap after the block with a statement more, and in a module of its own takes the options\' gap there', (source, expected) => {
		const { parse, build } = engines[storage];
		const root = parse(source);
		const more = [...root.statements(), build.identifier('z')] as never[];
		expect(String(root.$with.statements(...more).$render())).toBe(`${source}z\n`);
		expect(String(build.module(...more).$render())).toBe(expected);
	});
});
