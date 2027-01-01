import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import regex from '../src/index.ts';

const engines = await Promise.all(
	(['object', 'arena'] as const).flatMap((nodeStorage) =>
		(['compileTimeOnly', 'runtime'] as const).map(async (verifyStructure) => ({
			nodeStorage,
			verifyStructure,
			loose: await sharedEngine(() => createEngine(regex, { nodeStorage, verifyStructure })),
			strict: await sharedEngine(() => createEngine(regex, { nodeStorage, verifyStructure, api: 'strict' }))
		}))
	)
);

describe.each(engines)('a form named after a token takes the slot it leaves ($nodeStorage storage, $verifyStructure)', ({ loose, strict }) => {
	it.each([
		['loose', loose.build],
		['strict', strict.build as unknown as typeof loose.build]
	])('a lookaround takes its pattern, or the terms that build it (%s)', (_, build) => {
		const term = build.term(build.term.group({ content: build.patternCharacter('a') }));
		const pattern = build.pattern(term);
		expect(String(build.lookaheadAssertion.eq(pattern))).toBe('(?=a)');
		expect(String(build.lookaheadAssertion.bang(term))).toBe('(?!a)');
		expect(String(build.lookbehindAssertion.eq(pattern))).toBe('(?<=a)');
		expect(String(build.lookbehindAssertion.bang(term))).toBe('(?<!a)');
	});

	it('still takes the config where the builders take loose input', () => {
		const { build } = loose;
		const pattern = build.pattern(build.term(build.term.group({ content: build.patternCharacter('a') })));
		expect(String(build.lookaheadAssertion.eq({ pattern }))).toBe('(?=a)');
	});

	it('an assertion in a term takes its quantifier, which may be left out', () => {
		const { build } = loose;
		const written = (group: ReturnType<typeof build.term.group.startAssertion>): string => String(build.term(group));
		expect(written(build.term.group.startAssertion())).toBe('^');
		expect(written(build.term.group.startAssertion({}))).toBe('^');
		expect(written(build.term.group.anyCharacter(build.zeroOrMore({})))).toBe('.*');
	});
});
