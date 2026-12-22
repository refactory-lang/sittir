import { describe, expect, it } from 'vitest';
import java from '../src/index.ts';

describe('a java portable guard given a kind id or a token text before java has loaded', () => {
	it('throws, naming the language and asking for an engine first', () => {
		const message = "java: a portable guard given a kind id or a token's text reads the language's rows; create an engine for java first";
		expect(() => java.is.portable.type.primitive.boolean(java.kinds.BooleanType)).toThrow(message);
		expect(() => java.is.portable.type.primitive.boolean('boolean')).toThrow(message);
	});

	it('reads the rows an engine of a copied descriptor loaded', async () => {
		const copy = { ...java };
		using _engine = await copy.createEngine();
		expect(java.is.portable.type.primitive.boolean(java.kinds.BooleanType)).toBe(true);
		expect(java.is.portable.type.primitive.boolean('boolean')).toBe(true);
		expect(java.is.portable.type.primitive.boolean('bool')).toBe(false);
	});
});
