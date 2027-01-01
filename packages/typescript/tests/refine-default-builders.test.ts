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

describe.each(STORAGES)('a refine site builds its default form bare and each named form by name, in %s', (name) => {
	const ts = engines.get(name)!;
	const { build } = ts;
	const k = ts.kinds;
	const object = build.identifier('a');
	const property = build.identifier('b');

	const statementOf = (source: string): any => ts.parse(`${source}\n`).statements()[0];

	describe('member_expression', () => {
		const readBack = (text: string) => statementOf(`${text};`).expression();

		it.each([
			['bare', () => build.memberExpression({ object, property }), 'a.b', k.Dot],
			['dot', () => build.memberExpression.dot({ object, property }), 'a.b', k.Dot],
			['optional', () => build.memberExpression.optional({ object, property }), 'a?.b', k.OptionalChain],
			['bare given the pinned operator', () => build.memberExpression({ object, operator: '?.', property }), 'a?.b', k.OptionalChain]
		])('%s renders its text and reads back as the same form', (_, make, text, operator) => {
			const built = make();
			expect(built.$render()).toBe(text);
			expect(built.operator()).toBe(operator);
			const parsed = readBack(text);
			expect(parsed.$type).toBe(built.$type);
			expect(parsed.operator()).toBe(built.operator());
		});
	});
});
