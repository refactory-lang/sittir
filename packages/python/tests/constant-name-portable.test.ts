import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const engine = await sharedEngine(() => createEngine(language, { api: 'strict' }));

const readOf = async (source: string): Promise<Read> => {
	const runtime = await portableOn(engine);
	const holder = [...engine.parse(source).$query().$descendants].find((node) => (runtime.read(node as never) as Read | undefined)?.$path?.startsWith('declaration.') === true);
	return runtime.read(holder as never) as Read;
};

describe('a declaration whose name reads it as a constant', () => {
	it.each(['x: int\n', 'x: int = 1\n'])('refuses %j rebuilt as declaration.variable named FOO, which reads as declaration.constant', async (source) => {
		const runtime = await portableOn(engine);
		const read = await readOf(source);
		expect(read.$path).toBe('declaration.variable');
		expect(() => runtime.build({ ...read, name: 'FOO' } as never)).toThrow(/does not read as declaration\.variable/);
		expect((await readOf(source.replace('x', 'FOO'))).$path).toBe('declaration.constant');
	});

	it('refuses an assignment rebuilt with FOO on its left, which reads as declaration.constant', async () => {
		const runtime = await portableOn(engine);
		const assignment = (runtime.read(engine.parse('x = 1\n') as never) as { readonly statements: readonly Read[] }).statements[0]!;
		expect(assignment.$path).toBe('expression.assignment');
		expect(() => runtime.build({ ...assignment, left: 'FOO' } as never)).toThrow(/does not read as expression\.assignment/);
		expect((await readOf('FOO = 1\n')).$path).toBe('declaration.constant');
	});
});
