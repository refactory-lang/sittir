import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Built = { $render(): string };
type Build = (config: Record<string, unknown>) => Built;
type Read = Record<string, () => unknown>;

const tokens = (built: Built): string => built.$render().replace(/\s+/g, '');
const engines = {
	arena: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { verifyStructure: 'runtime', nodeStorage: 'object' }))
};

const arms = "an arm holds 'castExpressionArm' and needs 'castExpressionArm'; an arm holds 'types', 'value' and needs 'types', 'value'";

describe.each(Object.entries(engines))("a cast expression's choice of arms, in %s storage", (_, engine) => {
	const read = () => {
		const parsed = engine.parse('class C { Object f() { return (A & B) x; } }\n');
		const [cast] = [...parsed.$query().$descendants.ofType(engine.kinds.CastExpression)] as unknown as Read[];
		return { build: engine.build.castExpression as unknown as Build, types: cast!.types!(), value: cast!.value!() };
	};

	it("builds the arm of types and a value, and refuses a part of it or none in 'runtime' mode", () => {
		const { build, types, value } = read();
		expect(tokens(build({ types, value }))).toBe('(A&B)x');
		expect(() => build({ types })).toThrow(`cast_expression: fills 'types', which no arm of its choice admits; ${arms}`);
		expect(() => build({})).toThrow(`cast_expression: fills none of 'castExpressionArm', 'types', 'value', which no arm of its choice admits; ${arms}`);
	});
});
