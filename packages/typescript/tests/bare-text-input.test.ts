import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const ts = await createEngine(typescript);
const verifyingStrict = await createEngine(typescript, { verifyStructure: 'runtime', api: 'strict' });

describe('a text leaf slot takes a built node strictly and its text loosely', () => {
	it('rejects bare text strictly, naming the leaf builders', () => {
		// @ts-expect-error a strict slot takes a built node, not text
		expect(() => verifyingStrict.build.templateString('a')).toThrow(/a strict factory takes a built node, not a string/);
	});

	it('builds the first text kind, in lexical rank order, whose pattern accepts the text', () => {
		expect(ts.build.templateString('a').$render()).toBe('`a`');
	});

	it('throws when no text kind accepts the text', () => {
		expect(() => ts.build.templateString('')).toThrow(/^TemplateString\.elements: takes _template_chars, .*, not ""$/);
	});
	it('rejects bare text strictly in a node slot', () => {
		// @ts-expect-error a strict node slot takes a built node, not text
		expect(() => verifyingStrict.build.awaitExpression('x')).toThrow(/AwaitExpression\.expression: a strict factory takes a built node, not a string; expected a built /);
	});
});
