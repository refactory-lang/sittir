import { describe, expect, it } from 'vitest';
import rust from '../src/index.ts';

describe('a rust portable guard before any rust engine exists', () => {
	it('reads a kind id and a token text', () => {
		const { boolean, integral } = rust.is.portable.type.primitive;
		expect([boolean(rust.kinds.BoolKeyword), integral(rust.kinds.BoolKeyword)]).toEqual([true, false]);
		expect([boolean('bool'), boolean('boolean' as never)]).toEqual([true, false]);
	});
});
