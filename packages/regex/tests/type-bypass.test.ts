import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import regex from '../src/index.ts';
import * as raw from '../src/factories/raw.ts';

const trusting = await createEngine(regex, { api: 'strict' });
const verifying = await createEngine(regex, { api: 'strict', verifyStructure: 'runtime' });
const trustingObjects = await createEngine(regex, { api: 'strict', nodeStorage: 'object' });
const { buildCountQuantifierGroup } = scopeBuilders(trustingObjects, { ...raw });

const quantifier = (engine: typeof trusting, content: unknown) =>
	(engine.build.countQuantifier as unknown as (config: { content: unknown }) => { $render(): string })({ content });

describe('a value the strict types refuse, given anyway: the default mode trusts the types', () => {
	it('bare text in a node slot renders as verbatim by default, and is refused in runtime mode', () => {
		expect(quantifier(trusting, '3').$render()).toBe('{,3}');
		expect(() => quantifier(verifying, '3')).toThrow('CountQuantifier.content: a strict factory takes a built node, not a string');
	});

	it('a value of another type is refused by the record writer by default, by the native decode under object construction, and bare text before it in runtime mode', () => {
		expect(() => quantifier(trusting, 1n)).toThrow('a built record holds only nodes its own engine built, not a bigint');
		expect(() => quantifier(trusting, true)).toThrow('a built record holds only nodes its own engine built, not a boolean');
		expect(() => quantifier(trustingObjects, 1n).$render()).toThrow(/expected u16 kind_id, string, or object with \$type/);
		expect(() => quantifier(trustingObjects, true).$render()).toThrow(/expected u16 kind_id, string, or object with \$type/);
		expect(() => quantifier(verifying, 1n)).toThrow('CountQuantifier.content: a strict factory takes a built node, not a bigint');
	});

	it('a hidden helper of an object engine is never checked, and the native decode refuses a wrong-typed value in its optional leaf slot', () => {
		const rendered = (digits: unknown) => trustingObjects.render(buildCountQuantifierGroup(digits as never)).toString();
		expect(() => rendered(1n)).toThrow(/DecimalDigitsNode: expected a string, a kind id or an object, not a bigint/);
		expect(() => rendered(true)).toThrow(/DecimalDigitsNode: expected a string, a kind id or an object, not a boolean/);
		expect(() => rendered({})).toThrow(/DecimalDigitsNode: an object carries no `\$text`, and the kind has no fixed text/);
		expect(rendered('3')).toBe(',3');
	});
});
