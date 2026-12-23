import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import typescript from '../src/index.ts';
import type * as T from '../src/types.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(typescript, { nodeStorage })) })));

describe.each(engines)('a node given where its wrapper goes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;
	const parameter = engine.parse('function f(x: T) {}').$query().$descendants.find((node) => typeof node === 'object' && typescript.is.requiredParameter(node)) as T.RequiredParameter.Parsed;

	it("builds what the wrapper's own builder builds from it", () => {
		const signature = build.functionSignature({ name: 'f', parameters: parameter });
		expect(signature.parameters()).toMatchObject({ $type: kinds.FormalParametersElements });
		expect(String(signature)).toBe('function f(x: T);');
	});

	it('takes no node that only a kind deeper down could hold in several ways', () => {
		const negated = build.unaryExpression({ operator: '-', argument: 'a' });
		// @ts-expect-error `-a` is no assignment target
		void (() => build.assignmentExpression({ left: negated, right: 'b' }));
		expect(String(build.assignmentExpression({ left: build.identifier('a'), right: 'b' }))).toBe('a = b');
	});
});
