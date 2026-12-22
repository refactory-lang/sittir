import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import type { NodeStorageOptions } from '@sittir/types';
import python from '../src/index.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const STORAGES: readonly (readonly [string, NodeStorageOptions])[] = [
	['arena storage', {}],
	['object storage', { nodeStorage: 'object' }]
];

const runtimes = new Map(await Promise.all(STORAGES.map(async ([name, storage]) => [name, await portableRuntime(await sharedEngine(() => createEngine(python, { api: 'strict', ...storage })))] as const)));

describe.each(STORAGES)("a method's receiver is its first parameter, tested by its name, in %s", (name) => {
	const runtime = runtimes.get(name)!;
	const method = (source: string): Read => {
		const cls = (runtime.read(runtime.engine.parse(source)) as Read).statements as readonly Read[];
		return (cls[0]!.members as readonly Read[])[0]!;
	};
	const built = (source: string): string => {
		const statements = (runtime.read(runtime.engine.parse(source)) as Read).statements;
		return String(runtime.engine.render(runtime.build({ $path: 'file', statements } as never) as never));
	};

	it.each([
		['self with a parameter after it', 'class C:\n    def m(self, a):\n        pass\n', ['a']],
		['cls with a parameter after it', 'class C:\n    @classmethod\n    def f(cls, a):\n        pass\n', ['a']],
		['self alone', 'class C:\n    def m(self):\n        pass\n', undefined]
	] as const)('%s reads the receiver out of parameters and builds it back first', (_why, source, parameters) => {
		expect(method(source).parameters).toEqual(parameters);
		expect(built(source)).toBe(source);
	});

	it('keeps every parameter when the first is not named self or cls', () => {
		const source = 'class C:\n    def m(this, a):\n        pass\n';
		expect(method(source).parameters).toEqual(['this', 'a']);
		expect(built(source)).toBe(source);
	});
});
