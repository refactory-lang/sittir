import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import go from '../src/index.ts';
import { portableBuild } from '../src/portable/build.ts';

const engine = await sharedEngine(() => createEngine(go, { api: 'strict' }));
const runtime = await portableRuntime(engine);
const generated = scopeBuilders(engine, portableBuild) as unknown as { readonly literal: { readonly character: (input: object) => unknown } };

const escape = (value: string) => ({ $path: 'literal.string.escape', $value: value });

const runes: readonly (readonly [string, string, unknown])[] = [
	["'a'", 'rune_literal_plain', 'a'],
	["'\\x41'", 'rune_literal_escaped_hex_byte', escape('x41')],
	["'\\101'", 'rune_literal_escaped_octal_byte', escape('101')],
	["'\\u00e9'", 'rune_literal_escaped_little_u', escape('u00e9')],
	["'\\U0001F600'", 'rune_literal_escaped_big_u', escape('U0001F600')],
	["'\\n'", 'rune_literal_escaped_char', escape('n')]
];

const runeOf = (source: string) => {
	const parsed = engine.parse(`package p\nvar r = ${source}\n`);
	return [...parsed.$query().$descendants].flatMap((node) => (typeof node === 'object' ? [node] : [])).find((node) => engine.trivia.kindName(node.$type)?.startsWith('rune_literal') === true)!;
};

const builds: Readonly<Record<string, (structure: object) => unknown>> = {
	interpreted: (structure) => runtime.build(structure as never),
	generated: (structure) => generated.literal.character(structure)
};

describe('a Go rune literal', () => {
	it.each(runes)('%s parses as the Go spec production %s', (source, kind) => {
		expect(engine.trivia.kindName(runeOf(source).$type)).toBe(kind);
	});

	it.each(runes)('%s reads its content as one part of a string', (source, _, content) => {
		expect(runtime.read(runeOf(source) as never)).toEqual({ $path: 'literal.character', content });
	});

	describe.each(Object.entries(builds))('built %s', (_, build) => {
		it.each(runes)('%s builds back from its read', (source, __, content) => {
			expect(String(engine.render(build({ $path: 'literal.character', content }) as never))).toBe(source);
		});
	});

	it('refuses an escape no escape arm spells, and an escape spelled as plain text', () => {
		expect(() => runtime.build({ $path: 'literal.character', content: escape('q') } as never)).toThrow();
		expect(() => runtime.build({ $path: 'literal.character', content: '\\n' } as never)).toThrow();
	});
});
