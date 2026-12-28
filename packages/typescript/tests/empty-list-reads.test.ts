import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import typescript from '../src/index.ts';

const STORAGES = ['arena', 'object'] as const;
const engines = await Promise.all(
	STORAGES.map(async (nodeStorage) => ({
		nodeStorage,
		loose: await sharedEngine(() => createEngine(typescript, { nodeStorage })),
		strict: await sharedEngine(() => createEngine(typescript, { nodeStorage, api: 'strict' }))
	}))
);

describe.each(engines)('an empty list in $nodeStorage storage', ({ loose, strict }) => {
	it('builds the empty form in both APIs, and what it reads builds it again', () => {
		const bodies = [
			loose.build.interfaceBody(), loose.build.interfaceBody([]), loose.build.interfaceBody(loose.build.objectType([]).members()),
			strict.build.interfaceBody(), strict.build.interfaceBody([]), strict.build.interfaceBody(strict.build.objectType([]).members())
		];
		for (const body of bodies) {
			expect(body.members()).toEqual([]);
			expect(body.$render()).toBe('{}');
		}
	});

	it('keeps a class without type parameters free of its angle brackets', () => {
		const [found] = loose.parse('class A {}\n').statements();
		if (found === undefined || !loose.is.classDeclaration(found)) throw new Error('no class');
		expect(found.typeParameters()).toEqual([]);
		expect(found.$with.typeParameters(loose.build.typeParameter('T')).$with.typeParameters([]).$render().trim()).toBe('class A {}');
	});
});
