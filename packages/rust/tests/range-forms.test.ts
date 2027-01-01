import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

type Builder = ((...args: unknown[]) => object) & Record<string, ((...args: unknown[]) => object) | undefined>;

const engines = await Promise.all(
	(['object', 'arena'] as const).flatMap((nodeStorage) =>
		(['compileTimeOnly', 'runtime'] as const).map(async (verifyStructure) => ({
			nodeStorage,
			verifyStructure,
			loose: await sharedEngine(() => createEngine(rust, { nodeStorage, verifyStructure })),
			strict: await sharedEngine(() => createEngine(rust, { nodeStorage, verifyStructure, api: 'strict' }))
		}))
	)
);

describe.each(engines)('ranges are built by what they include ($nodeStorage storage, $verifyStructure)', ({ loose, strict, verifyStructure }) => {
	const { build, kinds } = loose;

	it.each([
		['expression', build.rangeExpression.bounded],
		['pattern', build.rangePattern.bounded]
	] as const)('a bounded %s range is exclusive unless its form says otherwise', (_, form) => {
		const bounded = form as unknown as Builder;
		const ends = { start: 'A', end: 'B' };
		expect(String(bounded(ends))).toBe('A..B');
		expect(String(bounded.exclusive!(ends))).toBe('A..B');
		expect(String(bounded.inclusive!(ends))).toBe('A..=B');
		expect(String(bounded.legacy!(ends))).toBe('A...B');
		expect(String(bounded({ ...ends, operator: '..=' }))).toBe('A..=B');
		expect((bounded.inclusive!(ends) as { operator(): unknown }).operator()).toBe(kinds.DotDotEq);
	});

	it('a pattern with only an end takes the end', () => {
		const { upperBounded } = build.rangePattern;
		const end = build.integerLiteral('5');
		expect(String(upperBounded(end))).toBe('..5');
		expect(String(upperBounded('5'))).toBe('..5');
		expect(String(upperBounded.exclusive('5'))).toBe('..5');
		expect(String(upperBounded.inclusive('5'))).toBe('..=5');
		expect(String(upperBounded.inclusive(end))).toBe('..=5');
		expect(String(upperBounded({ operator: '..=', end: '5' }))).toBe('..=5');
		expect(String(upperBounded({ end: '5' }))).toBe('..5');
		expect(String(upperBounded(kinds.SelfModule))).toBe('..self');
	});

	it('the strict surface takes nodes the same way', () => {
		const five = strict.build.integerLiteral.decimal({ content: '5' });
		const { bounded, upperBounded } = strict.build.rangePattern;
		expect(String(bounded.inclusive({ start: five, end: five }))).toBe('5..=5');
		expect(String(upperBounded(five))).toBe('..5');
		expect(String(upperBounded.inclusive(five))).toBe('..=5');
		expect(String(upperBounded({ operator: strict.kinds.DotDotEq, end: five }))).toBe('..=5');
	});

	it('an open range has one operator, so it has no forms', () => {
		expect(String(build.rangeExpression.lowerBounded('a'))).toBe('a..');
		expect(String(build.rangePattern.lowerBounded('A'))).toBe('A..');
		expect(String(build.rangeExpression.upperBounded('b'))).toBe('..b');
	});

	it('no form is named after a token a form sets', () => {
		for (const range of [build.rangeExpression.bounded, build.rangePattern.bounded, build.rangePattern.upperBounded] as unknown as Builder[]) {
			for (const name of ['dotDot', 'dotDotEq', 'dotDotDot']) expect(range[name]).toBeUndefined();
		}
	});

	it('what a form builds reads back as the same text', () => {
		const source = `fn f() { match x { ${build.rangePattern.bounded.inclusive({ start: '1', end: '2' })} | ${build.rangePattern.upperBounded.inclusive('0')} => ${build.rangeExpression.bounded({ start: 'a', end: 'b' })}, _ => y } }\n`;
		const tree = loose.parse(source);
		const found = [...tree.$query().$descendants].filter((node) => ([kinds.RangePatternBounded, kinds.RangePatternUpperBounded, kinds.RangeExpressionBounded] as unknown[]).includes((node as { readonly $type?: unknown }).$type));
		expect(found.map(String)).toEqual(['1..=2', '..=0', 'a..b']);
	});

	it.runIf(verifyStructure === 'runtime')('refuses a config that gives the operator a form sets', () => {
		const untyped = build.rangePattern as unknown as Record<string, Builder>;
		expect(() => untyped.bounded!.inclusive!({ start: '1', operator: '..', end: '2' })).toThrow("range_pattern_bounded: undeclared config key 'operator'");
		expect(() => untyped.upperBounded!.inclusive!({ operator: '..', end: '2' })).toThrow("range_pattern_upper_bounded: undeclared config key 'operator'");
	});
});
