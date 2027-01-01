import { describe, expect, expectTypeOf, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';
import type { Modifiers } from '../src/types.ts';

const jv = await sharedEngine(() => createEngine(java));
const objects = await sharedEngine(() => createEngine(java, { nodeStorage: 'object' }));
const verifying = await sharedEngine(() => createEngine(java, { verifyStructure: 'runtime' }));

describe('loose repeated-envelope inputs', () => {
	it('coerces a single text array per element', () => {
		expect(jv.build.modifiers(['public', 'static']).$render().toString()).toBe('public static');
		expect(objects.build.modifiers(['public', 'static']).elements()).toEqual([jv.kinds.PublicKeyword, jv.kinds.StaticKeyword]);
	});

	it('coerces a single enum array per element', () => {
		expect(jv.build.modifiers([jv.kinds.PublicKeyword, jv.kinds.StaticKeyword]).$render().toString()).toBe('public static');
		expect(objects.build.modifiers([jv.kinds.PublicKeyword, jv.kinds.StaticKeyword]).elements()).toEqual([jv.kinds.PublicKeyword, jv.kinds.StaticKeyword]);
	});

	it('accepts a readonly array', () => {
		const values = ['public', 'static'] as const;
		expect(jv.build.modifiers(values).$render().toString()).toBe('public static');
	});

	it('rejects an empty array for a non-empty repeat', () => {
		expectTypeOf<[[]]>().not.toMatchTypeOf<Modifiers.LooseArgs>();
		expect(() => Reflect.apply(verifying.build.modifiers, undefined, [[]])).toThrow('requires at least one element');
	});

	it('keeps config arrays equivalent to spread arguments', () => {
		const spread = jv.build.modifiers('public', 'static');
		const config = jv.build.modifiers({ elements: ['public', 'static'] });
		expect(config.elements()).toEqual(spread.elements());
		expect(config.$render().toString()).toBe(spread.$render().toString());
	});

	it('preserves held-node reconstruction', () => {
		const original = jv.build.modifiers('public', 'static');
		const rebuilt = jv.build.modifiers(original);
		expect(rebuilt.elements()).toEqual(original.elements());
		expect(rebuilt.$render().toString()).toBe('public static');
	});
});
