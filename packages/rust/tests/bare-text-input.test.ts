import { describe, expect, it } from 'vitest';
import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const rs = await createEngine(rust);
const rsStrict = await createEngine(rust, { api: 'strict' });
const verifyingStrict = await createEngine(rust, { verifyStructure: 'runtime', api: 'strict' });

describe('a text leaf slot takes a built node strictly and its text loosely', () => {
	it('takes the built leaf strictly and renders it', () => {
		const built = rsStrict.build.stringLiteral({ stringOpen: rsStrict.build.stringOpen('"'), elements: [rsStrict.build.stringContent('hi')] });
		expect(built.$render()).toBe('"hi"');
	});

	it('rejects bare text strictly, naming the leaf builder', () => {
		// @ts-expect-error a strict slot takes a built node, not text
		expect(() => verifyingStrict.build.stringLiteral({ stringOpen: '"', elements: [] })).toThrow(/a strict factory takes a built node, not a string; expected buildStringOpen/);
	});

	it('builds the sole text leaf from bare text when coercing', () => {
		expect(rs.build.stringLiteral({ stringOpen: '"', elements: [rs.build.stringContent('hi')] }).$render()).toBe('"hi"');
	});

	it('runs the leaf guard on unmatched text when coercing', () => {
		expect(() => rs.build.stringLiteral({ stringOpen: 'x', elements: [] })).toThrow(/^string_open: text does not match pattern/);
	});
	it('rejects bare text strictly in a node slot', () => {
		// @ts-expect-error a strict node slot takes a built node, not text
		expect(() => verifyingStrict.build.returnExpression('x')).toThrow(/ReturnExpression\.expression: a strict factory takes a built node, not a string; expected a built /);
	});
});

describe('a leaf guard checks the type before the empty check', () => {
	it('throws the type refusal, not a TypeError, when a no-argument leaf is called', () => {
		// @ts-expect-error a leaf takes its text
		expect(() => rs.build.charLiteral.empty()).toThrow(/^char_literal_empty: text must be a string/);
	});
});
