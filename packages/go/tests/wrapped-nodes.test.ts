import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { snapshotOf } from '@semmetree/common/utils';
import { structureOf } from '../../../examples/helpers.ts';
import go from '../src/index.ts';

const structure = (node: object): unknown => structureOf(snapshotOf(node));
const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(go, { nodeStorage })) })));

describe.each(engines)('a node given where its wrapper goes ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;
	const written = (node: unknown): string => String(node).replace(/\s+/g, '');

	it('makes a statement of a name in a block, and no label', () => {
		const block = build.block(build.identifier('a'));
		expect(written(block)).toBe('{a}');
		expect(structure(block)).toEqual(structure(build.block(build.statementList(build.expressionStatement('a')))));
		expect(structure(build.block('a'))).toEqual(structure(block));
	});

	it('puts a type into the arguments of a special call', () => {
		expect(written(build.specialArgumentList(build.identifier('T')))).toBe('(T)');
	});
});
