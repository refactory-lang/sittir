import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { snapshotOf } from '@semmetree/common/utils';
import { structureOf } from '../../../examples/helpers.ts';
import java from '../src/index.ts';

const structure = (node: object): unknown => structureOf(snapshotOf(node));
const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(java, { nodeStorage })) })));

describe.each(engines)('a node given where its wrapper goes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('takes a new object as an argument', () => {
		const made = build.unqualifiedObjectCreationExpression({ callee: 'A', arguments: [] });
		expect(String(build.argumentList(made)).replace(/\s+/g, '')).toBe('(newA())');
	});

	it('makes a statement of an expression', () => {
		const call = build.methodInvocation({ callee: 'f', arguments: [] });
		const block = build.block(call);
		expect(String(block).replace(/\s+/g, '')).toBe('{f();}');
		expect(structure(block)).toEqual(structure(build.block(build.expressionStatement(call))));
	});

	it('writes empty type arguments only where they may be empty', () => {
		const call = (typeArguments: readonly string[]) =>
			String(build.methodInvocation({ callee: { $type: kinds.MethodInvocationMember, object: 'o', property: 'f', typeArguments: typeArguments as never }, arguments: [] })).replace(/\s+/g, '');
		expect(call(['T'])).toBe('o.<T>f()');
		expect(call([])).toBe('o.f()');
		expect(String(build.unqualifiedObjectCreationExpression({ callee: build.genericType({ type: 'B', typeArguments: [] }), arguments: [] })).replace(/\s+/g, '')).toBe('newB<>()');
	});
});
