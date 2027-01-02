// A raw string's end token keeps the line breaks inside it as its source
// spells them, under either line ending, while the layout after it takes the
// render's line ending.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const engines = {
	object: await sharedEngine(() => createEngine(python, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(python, { nodeStorage: 'arena' }))
};

describe.each(['object', 'arena'] as const)('a raw string end in %s storage', (storage) => {
	const engine = engines[storage];

	it.each([
		['a CRLF', 'r"\\\r\n"'],
		['a lone CR', 'r"""\\\\\r"""'],
		['an LF', 'r"""\\\\\n"""']
	])('keeps %s inside it', (_, string) => {
		const root = engine.parse(`${string}\n`);
		expect(engine.render(root).toString()).toBe(`${string}\n`);
		expect(engine.render(root, { layout: { newline: '\r\n' } }).toString()).toBe(`${string}\r\n`);
		expect(engine.diagnostics.renderTemplates(root)).toBe(`${string}\n`);
	});
});

describe.each(['object', 'arena'] as const)('a line continuation, which is layout, in %s storage', (storage) => {
	const engine = engines[storage];

	it.each(['\n', '\r\n'])("read with %j, ends its line with the render's line ending, whole and in a changed copy", (own) => {
		const root = engine.parse(['x = 1 + \\', '    2', ''].join(own));
		const sum = (Array.from(root.$query().$descendants) as any[]).find((node) => typeof node.left === 'function' && String(node.left()) === '1');
		for (const newline of ['\n', '\r\n'] as const) {
			expect(engine.render(root, { layout: { newline } }).toString()).toBe(['x = 1 + \\', '    2', ''].join(newline));
			expect(engine.render(sum.$with.left(engine.build.integer('3')), { layout: { newline } }).toString()).toMatch(newline === '\n' ? /^3 \+ \\\n *2$/ : /^3 \+ \\\r\n *2$/);
		}
	});
});
