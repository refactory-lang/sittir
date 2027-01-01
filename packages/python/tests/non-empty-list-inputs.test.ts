import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';
import type { portableBuild } from '../src/portable/build.ts';

type InputOf<F extends (input: never) => unknown> = Parameters<F>[0];

export const set: InputOf<typeof portableBuild.expression.collection.set> = { $path: 'expression.collection.set', elements: ['a', 'b'] };
// @ts-expect-error a set holds at least one element
export const emptySet: InputOf<typeof portableBuild.expression.collection.set> = { $path: 'expression.collection.set', elements: [] };
// @ts-expect-error a bare tuple holds at least one element
export const emptyBareTuple: InputOf<typeof portableBuild.expression.collection.tuple.bare> = { elements: [] };
// @ts-expect-error an import names at least one module
export const emptyImport: InputOf<typeof portableBuild.statement.import> = { names: [] };

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const runtime = await portableOn(engine);

describe('a list the vocabulary takes non-empty stays non-empty in a narrowed input', () => {
	it('builds a set of elements', () => {
		expect(String(engine.render(runtime.build(set) as never))).toBe('{a, b}');
	});

	it('refuses an empty set at run time, as its type does', () => {
		expect(() => runtime.build(emptySet)).toThrow('requires at least one element');
	});
});
