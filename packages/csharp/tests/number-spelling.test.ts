import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { describe, expect, it } from 'vitest';
import csharp from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(csharp));
const { build } = engine;
const written = (node: Parameters<typeof engine.render>[0]): string => String(engine.render(node));

describe('a number written with a prefix or an exponent', () => {
	it('takes the lower-case letter unless the caller names the other', () => {
		expect(written(build.integerLiteral.hex('ff'))).toBe('0xff');
		expect(written(build.integerLiteral.hex('ff', { radixPrefix: '0X' }))).toBe('0Xff');
		expect(written(build.integerLiteral.binary('01'))).toBe('0b01');
		expect(written(build.realLiteral.scientific({ integer: '1', exponent: '5' }))).toBe('1e5');
	});

	it('keeps the exponent of a number with a point', () => {
		expect(written(build.realLiteral.point({ integer: '1', fraction: '5', exponent: '3' }))).toBe('1.5e3');
		expect(written(build.realLiteral.leadingPoint({ fraction: '5', exponent: '3' }))).toBe('.5e3');
		expect(written(build.realLiteral.point({ integer: '1', fraction: '5' }))).toBe('1.5');
	});

	it('keeps the letter of a parsed number', () => {
		for (const source of ['0XFF', '0B01', '1E5', '1.5E3', '.5E3']) expect(written(engine.parse(`var a = ${source};\n`))).toContain(source);
	});
});
