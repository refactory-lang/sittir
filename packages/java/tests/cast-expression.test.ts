import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Build = (config: Record<string, unknown>) => { $render(): string };
type Read = Record<string, () => unknown>;

const engines = {
	arena: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('a cast expression, in %s storage', (_, engine) => {
	const build = engine.build.castExpression as unknown as Build;
	const read = (cast: string): { types: readonly unknown[]; value: unknown } => {
		const parsed = engine.parse(`class C { Object f() { return ${cast}; } }\n`);
		const [found] = [...parsed.$query().$descendants.ofType(engine.kinds.CastExpression)] as unknown as Read[];
		return { types: found!.types!() as readonly unknown[], value: found!.value!() };
	};

	it.each(['(A) x', '(A & B) x', '(int) -x', '(A & B) !x', '(A) x++'])('holds its types and its value alike for one type and for several, and builds %s again', (source) => {
		const { types, value } = read(source);
		expect(types).toHaveLength(source.includes('&') ? 2 : 1);
		expect(build({ types, value }).$render().replace(/\s+/g, '')).toBe(source.replace(/\s+/g, ''));
	});

	it("refuses a build without a type or without a value in 'runtime' mode", () => {
		const { types, value } = read('(A) x');
		expect(() => build({ types })).toThrow("Missing required slot 'value'");
		expect(() => build({ value })).toThrow('cast_expression.types: requires at least');
	});
});
