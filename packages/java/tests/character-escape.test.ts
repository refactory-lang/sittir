import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(java, { api: 'strict' }));
const runtime = await portableOn(engine);
const { build, kinds } = engine;

const escape = ($value: string) => ({ $path: 'literal.string.escape', $value });
const literalIn = (source: string, ...ofKinds: readonly number[]) => {
	const parsed = engine.parse(`class C { Object o = ${source}; }`);
	return [...parsed.$query().$descendants].flatMap((node) => (typeof node === 'object' ? [node] : [])).find((node) => ofKinds.includes(node.$type))!;
};
const CHARACTERS = [kinds.CharacterLiteralEscapedSimple, kinds.CharacterLiteralEscapedOctal, kinds.CharacterLiteralEscapedUnicodeFixed];
const ESCAPES = [kinds.EscapeSequenceSimple, kinds.EscapeSequenceOctal, kinds.EscapeSequenceUnicodeFixed];

describe('a Java escape says what stands after the backslash, in a character as in a string', () => {
	it.each(['n', "'", '\\', '101', '7', 'u0041', 'uu0041'])('\\%s', (value) => {
		expect(runtime.read(literalIn(`"\\${value}"`, ...ESCAPES) as never)).toEqual(escape(value));
		const read = runtime.read(literalIn(`'\\${value}'`, ...CHARACTERS) as never);
		expect(read).toEqual({ $path: 'literal.character', content: escape(value) });
		expect(runtime.rebuilt(read as never)).toBe(`'\\${value}'`);
	});

	it('the direct builders take the same text for both', () => {
		expect(String(build.escapeSequence.simple('n'))).toBe('\\n');
		expect(String(build.characterLiteral.escaped.simple('n'))).toBe("'\\n'");
		expect(String(build.characterLiteral.escaped.octal('101'))).toBe("'\\101'");
	});
});
