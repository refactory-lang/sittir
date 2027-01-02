import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(go, { api: 'strict' }));
const runtime = await portableOn(engine);

const escape = (value: string) => ({ $path: 'literal.string.escape', $value: value });

const runes: readonly (readonly [string, string, unknown])[] = [
	["'a'", 'rune_literal_plain', 'a'],
	["'\\x41'", 'rune_literal_escaped_hex', escape('x41')],
	["'\\101'", 'rune_literal_escaped_octal', escape('101')],
	["'\\u00e9'", 'rune_literal_escaped_unicode_fixed', escape('u00e9')],
	["'\\U0001F600'", 'rune_literal_escaped_unicode_wide', escape('U0001F600')],
	["'\\n'", 'rune_literal_escaped_simple', escape('n')]
];

const runeOf = (source: string) => {
	const parsed = engine.parse(`package p\nvar r = ${source}\n`);
	return [...parsed.$query().$descendants].flatMap((node) => (typeof node === 'object' ? [node] : [])).find((node) => engine.trivia.kindName(node.$type)?.startsWith('rune_literal') === true)!;
};

describe('a Go rune literal', () => {
	it.each(runes)('%s parses as the Go spec production %s', (source, kind) => {
		expect(engine.trivia.kindName(runeOf(source).$type)).toBe(kind);
	});

	it.each(runes)('%s reads its content as one part of a string', (source, _, content) => {
		expect(runtime.read(runeOf(source) as never)).toEqual({ $path: 'literal.character', content });
	});

	it.each(runes)('%s builds back from its read', (source, _, content) => {
		expect(String(engine.render(runtime.build({ $path: 'literal.character', content }) as never))).toBe(source);
	});

	it('refuses an escape no escape arm spells, and an escape spelled as plain text', () => {
		expect(() => runtime.build({ $path: 'literal.character', content: escape('q') } as never)).toThrow();
		expect(() => runtime.build({ $path: 'literal.character', content: '\\n' } as never)).toThrow();
	});
});
