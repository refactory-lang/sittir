import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const runtime = await portableOn(await sharedEngine(() => createEngine(rust, { api: 'strict' })));
const render = (node: unknown): string => String(runtime.engine.render(node as never));

describe('expression.range keeps the arms whose slots tell the forms apart', () => {
	it.each([
		[{}, '..'],
		[{ start: 'a' }, 'a..']
	])('builds %j', (input, text) => {
		expect(render(runtime.build({ $path: 'expression.range', ...input } as never))).toBe(text);
	});

	it.each([{ start: 'a', end: 'b' }, { end: 'b' }])('refuses %j, whose path says whether the end belongs to the range', (input) => {
		expect(() => runtime.build({ $path: 'expression.range', ...input } as never)).toThrow('expression.range has no slot');
	});

	it.each([
		['expression.range.exclusive', { end: 'b' }, '..b'],
		['expression.range.inclusive', { end: 'b' }, '..=b'],
		['expression.range.exclusive', { start: 'a', end: 'b' }, 'a..b'],
		['expression.range.inclusive', { start: 'a', end: 'b' }, 'a..=b']
	])('builds %s from %j', (path, slots, text) => {
		expect(render(runtime.build({ $path: path, ...slots } as never))).toBe(text);
	});

	it.each(['r = ..b;', 'g(a, ..=b);', 'g(..b);', 'a[..b];', 'a && ..b;', 'return ..b;', 'match a { b @ ..=5 => 1, (c, ..5) => 2, ..5 | ..=6 => 3, _ => 4 };'])('sets a range that starts with its dots apart from what stands before it: %j', (statement) => {
		const oneLine = (text: string): string => text.trim().replace(/\s+/g, ' ').replace(/,? \}/g, ' }');
		const written = render(runtime.build(runtime.read(runtime.engine.parse(`fn f() { ${statement} }`)) as never));
		expect(oneLine(written)).toBe(oneLine(`fn f() { ${statement} }`));
	});

	it('still reads and rebuilds a parse of each form', () => {
		for (const range of ['a..b', 'a..=b', '..b', '..=b', '..*b', 'a..-b', 'a..', '..']) {
			const source = `fn f() {\n    let r = ${range};\n}\n`;
			expect(render(runtime.build(runtime.read(runtime.engine.parse(source)) as never))).toBe(source);
		}
	});
});
