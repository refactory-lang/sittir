import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

type Build = (config: Record<string, unknown>) => { $render(): string };
type Read = Record<string, () => unknown>;

const engines = {
	arena: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('a cast expression, in %s storage', (_, engine) => {
	const build = engine.build.castExpression as unknown as Build;
	const read = (cast: string): { type: { readonly $type: number }; expression: unknown } => {
		const parsed = engine.parse(`class C { Object f() { return ${cast}; } }\n`);
		const [found] = [...parsed.$query().$descendants.ofType(engine.kinds.CastExpression)] as unknown as Read[];
		return { type: found!.type!() as { readonly $type: number }, expression: found!.expression!() };
	};

	it.each(['(A) x', '(A & B) x', '(int) -x', '(A & B) !x', '(A) x++'])('holds one type, several of them as an intersection, and builds %s again', (source) => {
		const { type, expression } = read(source);
		expect(type.$type === engine.kinds.IntersectionType).toBe(source.includes('&'));
		expect(build({ type, expression }).$render().replace(/\s+/g, '')).toBe(source.replace(/\s+/g, ''));
	});

	it("refuses a build without a type or without a value in 'runtime' mode", () => {
		const { type, expression } = read('(A) x');
		expect(() => build({ type })).toThrow("Missing required slot 'expression'");
		expect(() => build({ expression })).toThrow("Missing required slot 'type'");
	});
});
