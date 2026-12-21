import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const engine = await sharedEngine(() => createEngine(language, { api: 'strict' }));

const readOf = async (source: string): Promise<Read> => {
	const runtime = await portableRuntime(engine);
	const holder = [...engine.parse(source).$query().$descendants].find((node) => (runtime.read(node as never) as Read | undefined)?.$path?.startsWith('declaration.') === true);
	return runtime.read(holder as never) as Read;
};

describe('a declaration whose name reads it as a constant', () => {
	it.each(['x: int\n', 'x = 1\n', 'x: int = 1\n'])('refuses %j rebuilt as declaration.variable named FOO, which reads as declaration.constant', async (source) => {
		const runtime = await portableRuntime(engine);
		const read = await readOf(source);
		expect(read.$path).toBe('declaration.variable');
		expect(() => runtime.build({ ...read, name: 'FOO' } as never)).toThrow(/does not read as declaration\.variable/);
		expect((await readOf(source.replace('x', 'FOO'))).$path).toBe('declaration.constant');
	});
});
