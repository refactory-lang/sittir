import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const is = language.is.portable;
const engine = await sharedEngine(() => createEngine(language, { api: 'strict' }));

describe("java's char is an integral type, by its alias", () => {
	it('is the character type, and the guards of the integral types hold for it', () => {
		const char = language.kinds.CharKeyword;
		expect(is.type.primitive.character(char)).toBe(true);
		expect(is.type.primitive.integral.character(char)).toBe(true);
		expect(is.type.primitive.integral(char)).toBe(true);
		expect(is.type.primitive.integral.int16(char)).toBe(false);
		expect(is.type.primitive.integral.character(language.kinds.ShortKeyword)).toBe(false);
	});

	it('reads as its word, and the guards hold for the word', async () => {
		const { read } = await portableOn(engine);
		const field = [...engine.parse('class A { char c; }\n').$query().$descendants.ofType(engine.kinds.FieldDeclaration)][0]!;
		const { type } = read(field) as { readonly type: unknown };
		expect(type).toBe('char');
		using portable = await createEngine(language, { api: 'portable' });
		expect(portable.is.type.primitive.character('char')).toBe(true);
		expect(portable.is.type.primitive.integral('char')).toBe(true);
		expect(portable.is.type.primitive.integral('double')).toBe(false);
	});
});
