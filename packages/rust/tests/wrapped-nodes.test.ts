import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(rust, { nodeStorage })) })));

describe.each(engines)('a node given where its wrapper goes ($nodeStorage storage)', ({ engine }) => {
	const { build } = engine;

	it('takes one parameter after the receiver, without the wrapper for its attributes', () => {
		const parameter = build.parameter({ name: 'x', type: 'T' });
		expect(String(build.parametersElementsReceiver({ content: build.selfParameter(), parametersElementsReceiverGroup: parameter }))).toBe('self, x: T');
	});

	it('takes no list node inside an array of its items', () => {
		const items = build.tupleExpressionElements('a', 'b');
		// @ts-expect-error an array holds the items themselves
		void (() => build.tupleExpression({ elements: [items] }));
		expect(String(build.tupleExpression({ elements: items }))).toBe('(a, b)');
	});
});
