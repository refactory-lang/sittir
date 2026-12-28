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

describe.each(Object.entries(engines))("a subpattern's member, in %s storage", (_, engine) => {
	it('is a name or an expression, each built back from its parse', () => {
		const parsed = engine.parse('var b = x is { P: 1, Q.R: 2 };\n');
		const read = [...parsed.$query().$descendants.ofType(engine.kinds.Subpattern)] as unknown as Read[];
		const build = engine.build.subpattern as unknown as Build;
		expect(read.map((subpattern) => tokens(build({ member: subpattern.member!(), pattern: subpattern.pattern!() })))).toEqual(['P:1', 'Q.R:2']);
	});
});

const stringSlots = ['interpolationVerbatimStart', 'interpolationRawStart', 'interpolationStartQuote', 'elements', 'interpolationEndQuote'];

describe.each(Object.entries(engines))("an interpolated string's arms, in %s storage", (_, engine) => {
	it.each([
		['regular', '$"a{b}"'],
		['verbatim', '@$"c{d}"'],
		['raw', '$"""e{f}"""']
	])("rebuilds a %s string from its parse in 'runtime' mode", (form, text) => {
		const parsed = engine.parse(`var s = ${text};\n`);
		const [string] = [...parsed.$query().$descendants.ofType(engine.kinds.InterpolatedStringExpression)] as unknown as Read[];
		const config = Object.fromEntries(
			stringSlots.flatMap((slot) => {
				const value = string![slot]?.();
				return value === undefined || value === null || (Array.isArray(value) && value.length === 0) ? [] : [[slot, value]];
			})
		);
		const build = (engine.build as unknown as { interpolatedStringExpression: Record<string, Build> }).interpolatedStringExpression[form]!;
		expect(tokens(build(config))).toBe(text);
	});
});
