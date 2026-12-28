import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';

const STORAGES = ['arena', 'object'] as const;
const engines = await Promise.all(
	STORAGES.map(async (nodeStorage) => ({
		nodeStorage,
		loose: await sharedEngine(() => createEngine(python, { nodeStorage })),
		strict: await sharedEngine(() => createEngine(python, { nodeStorage, api: 'strict' }))
	}))
);

const none: readonly never[] = [];

describe.each(engines)('an empty list in $nodeStorage storage', ({ loose, strict }) => {
	const functionOf = (source: string) => {
		const [found] = loose.parse(source).statements();
		if (found === undefined || !loose.is.functionDefinition(found)) throw new Error(`no function in ${source}`);
		return found;
	};

	it('reads as [] where the source leaves its brackets out', () => {
		expect(functionOf('def f(): pass\n').typeParameters()).toEqual([]);
		expect(functionOf('def f[T](): pass\n').typeParameters()).toHaveLength(1);
	});

	it('leaves the brackets out when it is set, as an array or as no items', () => {
		const generic = functionOf('def f[T](): pass\n');
		for (const cleared of [generic.$with.typeParameters([]), generic.$with.typeParameters(...none), generic.$with.typeParameters(undefined)]) {
			expect(cleared.typeParameters()).toEqual([]);
			expect(cleared.$render()).toBe('def f(): pass');
		}
	});

	it('builds the empty form in both APIs, and what it reads builds it again', () => {
		const lists = [
			loose.build.list(), loose.build.list([]), loose.build.list(...none), loose.build.list(loose.build.list([]).elements()),
			strict.build.list(), strict.build.list([]), strict.build.list(...none), strict.build.list(strict.build.list([]).elements())
		];
		for (const list of lists) {
			expect(list.elements()).toEqual([]);
			expect(list.$render()).toBe('[]');
		}
		for (const parameters of [loose.build.parameters([]), strict.build.parameters([])]) expect(parameters.$render()).toBe('()');
	});
});
