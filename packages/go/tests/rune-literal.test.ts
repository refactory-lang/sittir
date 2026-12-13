import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import go from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(go, { api: 'strict' }));

const runes: readonly (readonly [string, string])[] = [
	["'a'", 'rune_literal_plain'],
	["'\\x41'", 'rune_literal_escaped_hex_byte'],
	["'\\101'", 'rune_literal_escaped_octal_byte'],
	["'\\u00e9'", 'rune_literal_escaped_little_u'],
	["'\\U0001F600'", 'rune_literal_escaped_big_u'],
	["'\\n'", 'rune_literal_escaped_char']
];

const runeOf = (source: string) => {
	const parsed = engine.parse(`package p\nvar r = ${source}\n`);
	return [...parsed.$query().$descendants].flatMap((node) => (typeof node === 'object' ? [node] : [])).find((node) => engine.trivia.kindName(node.$type)?.startsWith('rune_literal') === true)!;
};

describe('a Go rune literal', () => {
	it.each(runes)('%s parses as the Go spec production %s', (source, kind) => {
		expect(engine.trivia.kindName(runeOf(source).$type)).toBe(kind);
	});
});
