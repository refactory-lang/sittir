import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import { snapshotOf } from '@sittir/common/utils';
import { structureOf } from '../../../examples/helpers.ts';
import java from '../src/index.ts';

const structure = (node: object): unknown => structureOf(snapshotOf(node));
const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(java, { nodeStorage })) })));

describe.each(engines)('a node given where its wrapper goes ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;

	it('takes a new object as an argument', () => {
		const made = build.unqualifiedObjectCreationExpression({ type: 'A', arguments: [] });
		expect(String(build.argumentList(made)).replace(/\s+/g, '')).toBe('(newA())');
	});

	it('makes a statement of an expression', () => {
		const call = build.methodInvocation({ content: 'f', arguments: [] });
		const block = build.block(call);
		expect(String(block).replace(/\s+/g, '')).toBe('{f();}');
		expect(structure(block)).toEqual(structure(build.block(build.expressionStatement(call))));
	});
});
