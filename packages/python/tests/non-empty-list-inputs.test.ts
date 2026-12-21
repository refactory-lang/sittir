import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';
import { portableBuild } from '../src/portable/build.ts';

type InputOf<F extends (input: never) => unknown> = Parameters<F>[0];

export const set: InputOf<typeof portableBuild.expression.collection.set> = { $path: 'expression.collection.set', elements: ['a', 'b'] };
// @ts-expect-error a set holds at least one element
export const emptySet: InputOf<typeof portableBuild.expression.collection.set> = { $path: 'expression.collection.set', elements: [] };
// @ts-expect-error a bare tuple holds at least one element
export const emptyBareTuple: InputOf<typeof portableBuild.expression.collection.tuple.bare> = { elements: [] };
// @ts-expect-error an import names at least one module
export const emptyImport: InputOf<typeof portableBuild.statement.import> = { names: [] };

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const runtime = await portableRuntime(engine);
const generated = scopeBuilders(engine, portableBuild) as unknown as { readonly expression: { readonly collection: { readonly set: (input: object) => unknown } } };

describe('a list the vocabulary takes non-empty stays non-empty in a narrowed input', () => {
	it('builds a set of elements as the interpreter builds it', () => {
		expect(String(engine.render(generated.expression.collection.set(set) as never))).toBe(String(engine.render(runtime.build(set as never) as never)));
	});

	it('refuses an empty set at run time, as its type does', () => {
		expect(() => generated.expression.collection.set(emptySet)).toThrow('requires at least one element');
	});
});
