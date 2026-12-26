import { describe, it, expect } from 'vitest';
import { decimalSpelling, integerValue, numberRefusal, numberText } from '../src/number.ts';
import { exactDecimalFrom, exactFloatFrom, floatFrom } from '../src/portable/project-values.ts';

describe('numberText', () => {
	it('writes an integer in the base of the slot with its prefix', () => {
		expect(numberText(16, '0x', 255)).toBe('0xff');
		expect(numberText(8, '0o', 8)).toBe('0o10');
		expect(numberText(2, '0b', 5)).toBe('0b101');
		expect(numberText(10, '', 255)).toBe('255');
	});
	it('writes a bigint as plain digits in the base of the slot', () => {
		expect(numberText(10, '', 12345678901234567890n)).toBe('12345678901234567890');
		expect(numberText(16, '0x', 255n)).toBe('0xff');
	});
	it('writes a float as its own text, and a whole number with the spelling the float literal takes', () => {
		expect(numberText('float', '.0', 1.5)).toBe('1.5');
		expect(numberText('float', '.0', 1)).toBe('1.0');
		expect(numberText('float', 'e0', 1)).toBe('1e0');
		expect(numberText('float', '.0', 1e21)).toBe('1e+21');
	});
	it('leaves text and undefined untouched', () => {
		expect(numberText(16, '0x', 'ff')).toBe('ff');
		expect(numberText(16, '0x', undefined)).toBeUndefined();
	});
	it('leaves a fraction in an integer base as its plain text, for the slot guard to reject', () => {
		expect(numberText(16, '0x', 1.5)).toBe('1.5');
	});
	it('refuses a negative value: a negative number is a unary minus applied to a positive literal', () => {
		expect(() => numberText(16, '0x', -1)).toThrow(/a negative number is a unary minus applied to a positive literal; build the literal from its absolute value/);
		expect(() => numberText(10, '', -1n)).toThrow(/unary minus/);
		expect(() => numberText('float', '.0', -1.5)).toThrow(/unary minus/);
		expect(() => numberText(10, '', -0)).toThrow(/numberText: -0: a negative number is a unary minus/);
		expect(() => numberText('float', '.0', -0)).toThrow(/numberText: -0: a negative number is a unary minus/);
	});
	it('refuses a number with no literal spelling', () => {
		expect(() => numberText('float', '.0', Number.NaN)).toThrow(/no literal spelling/);
		expect(() => numberText(10, '', Number.POSITIVE_INFINITY)).toThrow(/no literal spelling/);
	});
	it('refuses an integer past the safe range: it has already lost precision', () => {
		expect(() => numberText(10, '', 2 ** 53)).toThrow(/pass it as a bigint/);
		expect(numberText(10, '', Number.MAX_SAFE_INTEGER)).toBe('9007199254740991');
	});
	it('refuses a bigint for a float literal', () => {
		expect(() => numberText('float', '.0', 1n)).toThrow(/cannot spell a float literal/);
		expect(() => numberText('hex-float', '0x', 1n)).toThrow(/cannot spell a float literal/);
	});
	it('writes a hexadecimal float with its significand in base sixteen and a power of two', () => {
		expect(numberText('hex-float', '0x', 12)).toBe('0x1.8p3');
		expect(numberText('hex-float', '0x', 1)).toBe('0x1p0');
		expect(numberText('hex-float', '0x', 0.1)).toBe('0x1.999999999999ap-4');
		expect(numberText('hex-float', '0x', 0)).toBe('0x0p0');
		expect(numberText('hex-float', '0x', Number.MAX_VALUE)).toBe('0x1.fffffffffffffp1023');
		expect(numberText('hex-float', '0x', Number.MIN_VALUE)).toBe('0x0.0000000000001p-1022');
		expect(() => numberText('hex-float', '0x', -1.5)).toThrow(/unary minus/);
	});
});

describe('floatFrom', () => {
	it('reads a decimal float with digit separators wherever its grammar takes them', () => {
		expect(floatFrom('1.5e3')).toBe(1500);
		expect(floatFrom('.5')).toBe(0.5);
		expect(floatFrom('1__0.0_1')).toBe(10.01);
		expect(floatFrom('1_.5_')).toBe(1.5);
	});
	it('reads a hexadecimal float as the number it means', () => {
		expect(floatFrom('0x1.8p3')).toBe(12);
		expect(floatFrom('0X1P+2')).toBe(4);
		expect(floatFrom('0x.8p0')).toBe(0.5);
		expect(floatFrom('0x1.p-2')).toBe(0.25);
		expect(floatFrom('0X_1FFFP-16')).toBe(0.1249847412109375);
	});
	it('rounds a hexadecimal float once, to the nearest number and to even on a tie', () => {
		expect(floatFrom('0x1.00000000000008p0')).toBe(1);
		expect(floatFrom('0x1.000000000000081p0')).toBe(1 + Number.EPSILON);
		expect(floatFrom('0x1.00000000000018p0')).toBe(1 + 2 * Number.EPSILON);
		expect(floatFrom('0x1p-1074')).toBe(Number.MIN_VALUE);
		expect(floatFrom('0x1p-1075')).toBe(0);
		expect(floatFrom('0x1p-999999999')).toBe(0);
	});
	it('reads nothing from a text that is no float, or that no number holds', () => {
		for (const text of ['0x1.8', '0xp3', '0x1.gp3', '1e400', '0x1p1024', '0x1p999999999', 'x', undefined]) expect(floatFrom(text)).toBeUndefined();
	});
	it('reads back what numberText writes', () => {
		for (const value of [0, 1, 12, 0.1, 1 / 3, 1e300, 5e-324, 2 ** -1022, Number.MAX_VALUE, Math.PI]) expect(floatFrom(numberText('hex-float', '0x', value))).toBe(value);
	});
});

describe('numberRefusal', () => {
	it('refuses a negative value for a leaf whose guard rejects a sign', () => {
		expect(numberRefusal(-1, true, false)).toMatch(/unary minus/);
		expect(numberRefusal(-1n, true, false)).toMatch(/unary minus/);
		expect(numberRefusal(-0, false, false)).toMatch(/^-0: /);
	});
	it('admits a negative value for a leaf whose guard spells a sign', () => {
		expect(numberRefusal(-1, true, true)).toBeUndefined();
		expect(numberRefusal(-1n, true, true)).toBeUndefined();
		expect(numberRefusal(-1.5, false, true)).toBeUndefined();
	});
	it('still refuses what no signed literal spells', () => {
		expect(numberRefusal(Number.NEGATIVE_INFINITY, false, true)).toMatch(/no literal spelling/);
		expect(numberRefusal(-(2 ** 53), true, true)).toMatch(/pass it as a bigint/);
	});
});

describe('integerValue', () => {
	it('reads the integer a text spells in its base after its affix in either case, with digit separators anywhere after the affix', () => {
		expect(integerValue(10, '', '1_')).toBe(1n);
		expect(integerValue(10, '', '1__0')).toBe(10n);
		expect(integerValue(16, '0x', '0x_ff')).toBe(255n);
		expect(integerValue(16, '0x', '0XFF')).toBe(255n);
		expect(integerValue(8, '0o', '0o_7_7')).toBe(63n);
		expect(integerValue(2, '0b', '0b101')).toBe(5n);
		expect(integerValue(10, '', '12345678901234567890')).toBe(12345678901234567890n);
	});
	it('reads nothing from a text with no digit, a digit outside its base, or a missing affix', () => {
		expect(integerValue(16, '0x', '0x_')).toBeUndefined();
		expect(integerValue(8, '0o', '0o8')).toBeUndefined();
		expect(integerValue(16, '0x', 'ff')).toBeUndefined();
	});
	it('converts a long literal in one native step', () => {
		const digits = '9'.repeat(500_000);
		expect(integerValue(10, '', digits)).toBe(BigInt(digits));
	});
});

describe('decimalSpelling', () => {
	const point = { integer: 'integer', fraction: 'fraction', exponent: 'exponent', marker: 'marker', exponentSign: 'exponentSign' } as const;
	const scientific = { integer: 'integer', exponent: 'exponent', marker: 'marker', exponentSign: 'exponentSign' } as const;
	it('spells a number in its decimal parts, writing a fraction the parts always hold', () => {
		expect(decimalSpelling(1.5, point, false)).toEqual({ integer: '1', fraction: '5' });
		expect(decimalSpelling(3, point, false)).toEqual({ integer: '3', fraction: '0' });
		expect(decimalSpelling(0.0015, point, false)).toEqual({ integer: '0', fraction: '0015' });
	});
	it('writes an exponent with its marker, and its sign only when negative', () => {
		expect(decimalSpelling(1e21, point, false)).toEqual({ integer: '1', fraction: '0', exponent: '21', marker: 'e' });
		expect(decimalSpelling(100000, scientific, true)).toEqual({ integer: '1', exponent: '5', marker: 'e' });
		expect(decimalSpelling(0.0015, scientific, true)).toEqual({ integer: '15', exponent: '4', marker: 'e', exponentSign: '-' });
	});
	it('leaves out the integer where the parts have none and the number has no whole part', () => {
		expect(decimalSpelling(0.5, { fraction: 'fraction', exponent: 'exponent', marker: 'marker', exponentSign: 'exponentSign' }, false)).toEqual({ fraction: '5' });
	});
	it('spells nothing the parts cannot hold', () => {
		expect(decimalSpelling(1e21, { integer: 'integer', fraction: 'fraction' }, false)).toBeUndefined();
		expect(decimalSpelling(1.5, { fraction: 'fraction' }, false)).toBeUndefined();
		expect(decimalSpelling(Number.NaN, point, false)).toBeUndefined();
		expect(decimalSpelling(-1, point, false)).toBeUndefined();
	});
	it('types the marker and the sign as the texts it writes, and a scientific spelling as always holding its exponent', () => {
		const spelled = decimalSpelling(100000, scientific, true)!;
		const exponent: string = spelled.exponent;
		const marker: 'e' = spelled.marker;
		const sign: '-' | undefined = spelled.exponentSign;
		const integer: string = spelled.integer;
		expect([integer, exponent, marker, sign]).toEqual(['1', '5', 'e', undefined]);
		const leading = decimalSpelling(0.5, { fraction: 'fraction' }, false)!;
		const fraction: string = leading.fraction;
		expect(fraction).toBe('5');
	});
});

describe('exactFloatFrom', () => {
	it.each([
		['0.1', 0.1],
		['2.50', 2.5],
		['0.0', 0],
		['1e400', undefined],
		['1e-400', undefined],
		['1e-7', 1e-7],
		['1_000.5e-3', 1.0005],
		['123456789012345678.0', undefined],
		['123456789012345680.0', 123456789012345680],
		['3.141592653589793', Math.PI],
		['3.14159265358979323846264338327950288', undefined],
		['0x1p-2', 0.25],
		['0x1.fffffffffffffp0', 2 - 2 ** -52],
		['0x1.fffffffffffff8p0', undefined],
		['0x1p-1074', 5e-324],
		['0x1p-1075', undefined],
		['0x1p1024', undefined],
		['0x0p0', 0]
	])('reads %s as a number only where the number written out is the same value', (text, value) => {
		expect(exactFloatFrom(text)).toBe(value);
	});

	it('reads the parts of a decimal the same way', () => {
		expect(exactDecimalFrom('3', '14159265358979323846', undefined, undefined)).toBeUndefined();
		expect(exactDecimalFrom('1', undefined, '3', '-')).toBe(0.001);
	});
});
