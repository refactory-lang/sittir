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

const arms = "an arm holds 'expression' and needs 'expression'; an arm holds 'identifier' and needs 'identifier'";

describe.each(Object.entries(engines))("a subpattern's choice of arms, in %s storage", (_, engine) => {
	const read = () => {
		const parsed = engine.parse('var b = x is { P: 1, Q.R: 2 };\n');
		const [named, dotted] = [...parsed.$query().$descendants.ofType(engine.kinds.Subpattern)] as unknown as Read[];
		const arm = (subpattern: Read) => subpattern.subpatternArm!() as Read;
		return {
			build: (engine.build.subpattern as unknown as { arm: Build }).arm,
			pattern: named!.pattern!(),
			identifier: arm(named!).identifier!(),
			expression: arm(dotted!).expression!()
		};
	};

	it("builds either arm, and refuses both and neither in 'runtime' mode", () => {
		const { build, pattern, identifier, expression } = read();
		expect(tokens(build({ pattern, identifier }))).toBe('P:1');
		expect(tokens(build({ pattern, expression }))).toBe('Q.R:1');
		expect(() => build({ pattern, identifier, expression })).toThrow(`subpattern_arm: fills 'expression', 'identifier', which no arm of its choice admits; ${arms}`);
		expect(() => build({ pattern })).toThrow(`subpattern_arm: fills none of 'expression', 'identifier', which no arm of its choice admits; ${arms}`);
	});
});

const stringSlots = [
	'interpolationRegularStart',
	'interpolationVerbatimStart',
	'interpolationRawStart',
	'interpolationStartQuote',
	'interpolatedStringContents',
	'interpolatedVerbatimStringContents',
	'interpolatedRawStringContents',
	'interpolationEndQuote'
];

describe.each(Object.entries(engines))("an interpolated string's arms, in %s storage", (_, engine) => {
	it.each([
		['regular', '$"a{b}"'],
		['verbatim', '@$"c{d}"'],
		['raw', '$"""e{f}"""']
	])("rebuilds a %s string from its parse in 'runtime' mode", (_, text) => {
		const parsed = engine.parse(`var s = ${text};\n`);
		const [string] = [...parsed.$query().$descendants.ofType(engine.kinds.InterpolatedStringExpression)] as unknown as Read[];
		const config = Object.fromEntries(
			stringSlots.flatMap((slot) => {
				const value = string![slot]!();
				return value === undefined || value === null || (Array.isArray(value) && value.length === 0) ? [] : [[slot, value]];
			})
		);
		const build = (engine.build as unknown as { interpolatedStringExpression: Build }).interpolatedStringExpression;
		expect(tokens(build(config))).toBe(text);
	});
});
