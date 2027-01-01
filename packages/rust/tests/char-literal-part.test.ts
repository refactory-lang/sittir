import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(rust, { api: 'strict' }));
const runtime = await portableOn(engine);

const escape = (value: string) => ({ $path: 'literal.string.escape', $value: value });

const chars: readonly (readonly [string, unknown])[] = [
	["'a'", 'a'],
	["'\\n'", escape('n')],
	["'\\''", escape("'")],
	["'\\x41'", escape('x41')],
	["'\\u{1F600}'", escape('u{1F600}')]
];

const charOf = (source: string) => {
	const parsed = engine.parse(`fn f() { let c = ${source}; }\n`);
	return [...parsed.$query().$descendants].flatMap((node) => (typeof node === 'object' ? [node] : [])).find((node) => engine.trivia.kindName(node.$type)?.startsWith('char_literal') === true)!;
};

describe('a Rust character literal', () => {
	it.each(chars)('%s reads its content as one part of a string', (source, content) => {
		expect(runtime.read(charOf(source) as never)).toEqual({ $path: 'literal.character', content });
	});

	it.each(chars)('%s builds back from its read', (source, content) => {
		const built = runtime.build({ $path: 'declaration.variable', name: 'c', value: { $path: 'literal.character', content } });
		expect(String(engine.render(built as never))).toBe(`let c = ${source};`);
	});

	it('refuses an escape no escape arm spells, and an escape spelled as plain text', () => {
		expect(() => runtime.build({ $path: 'literal.character', content: escape('ab') } as never)).toThrow();
		expect(() => runtime.build({ $path: 'literal.character', content: '\\n' } as never)).toThrow();
	});
});
