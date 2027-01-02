import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import type { NodeStorageOptions } from '@semmetree/types';
import typescript from '../src/index.ts';

const STORAGES: readonly (readonly [string, NodeStorageOptions])[] = [
	['arena storage', {}],
	['object storage', { nodeStorage: 'object' }]
];

const engines = new Map(await Promise.all(STORAGES.map(async ([name, storage]) => [name, await sharedEngine(() => createEngine(typescript, storage))] as const)));

describe.each(STORAGES)('a field a refine form pins has no $with setter, in %s', (name) => {
	const ts = engines.get(name)!;
	const { build } = ts;
	const object = build.identifier('a');
	const property = build.identifier('b');

	it('has no $with.operator on a built node', () => {
		expect('operator' in build.memberExpression({ object, property }).$with).toBe(false);
	});

	it('has none on a parsed node either', () => {
		const statement: any = ts.parse('x.y;\n').statements()[0];
		expect('operator' in statement.expression().$with).toBe(false);
	});

	it('keeps the other setters of the same kind', () => {
		const setters = build.memberExpression({ object, property }).$with;
		expect('object' in setters).toBe(true);
		expect('property' in setters).toBe(true);
	});

	it('switches form by building with the other form builder', () => {
		expect(build.memberExpression.optional({ object, property }).$render()).toBe('a?.b');
	});
});
