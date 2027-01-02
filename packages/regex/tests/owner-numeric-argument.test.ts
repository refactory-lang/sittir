import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import { sharedEngine } from '@semmetree/common/testing';
import regex from '../src/index.ts';
import * as raw from '../src/factories/raw.ts';

const rx = await createEngine(regex);
const rxStrict = await createEngine(regex, { api: 'strict' });
const verifyingStrict = await createEngine(regex, { verifyStructure: 'runtime', api: 'strict' });
const { buildCountQuantifierGroup } = scopeBuilders(rx, { ...raw });
const rxObjects = await sharedEngine(() => createEngine(regex, { nodeStorage: 'object' }));
const objectBuilders = scopeBuilders(rxObjects, { ...raw });

describe('a strict builder whose one slot holds a numeric leaf', () => {
	it('takes the built leaf', () => {
		const digits = rx.build.decimalDigits(3);
		const held = buildCountQuantifierGroup(digits).decimalDigits();
		expect(held?.$type).toBe(digits.$type);
		expect(held?.$text()).toBe('3');
	});

	it('does not take the leaf\'s number: a scalar to a leaf is coercion', () => {
		// @ts-expect-error a number is not a built leaf
		const fromNumber = objectBuilders.buildCountQuantifierGroup(3);
		expect(() => rxObjects.render(fromNumber as never).toString()).toThrow(/DecimalDigitsNode renders from a node, not a kind id/);
		// @ts-expect-error a bigint is not a built leaf
		expect(() => verifyingStrict.build.countQuantifier({ content: 1n })).toThrow(
			'CountQuantifier.content: a strict factory takes a built node, not a bigint; expected buildDecimalDigits(…), or the default engine\'s builder, which takes loose input'
		);
	});

	it('leaves the number to the loose entry', () => {
		expect(rxStrict.build.countQuantifier).toBeTypeOf('function');
		expect(rx.build.decimalDigits(3).$text()).toBe('3');
	});
});
