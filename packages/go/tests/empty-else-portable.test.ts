import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

describe.each(Object.entries(engines))('the else of an if, in %s storage', (_, engine) => {
	const ifOf = async (statement: string) => {
		const runtime = await portableOn(engine);
		const parsed = engine.parse(`package p\nfunc f() { ${statement} }\n`);
		expect(parsed.$errors).toHaveLength(0);
		const node = [...parsed.$query().$descendants.ofType((engine.kinds as unknown as Record<string, number>).IfStatement as never)][0]!;
		const read = runtime.read(node as never) as Record<string, unknown>;
		return { read, rebuilt: withoutSpace(runtime.rebuilt(read)) };
	};

	it.each([
		['if x { a() }', undefined],
		['if x { a() } else { }', []],
		['if x { } else { }', []],
		['if x { a() } else { b }', ['b']],
		['if x { a() } else { b; c }', ['b', 'c']]
	])('%s reads its alternative and builds back', async (statement, alternative) => {
		const { read, rebuilt } = await ifOf(statement);
		expect(read.alternative).toEqual(alternative);
		expect(rebuilt.replaceAll(';', '')).toBe(withoutSpace(statement).replaceAll(';', ''));
	});

	it('an else that holds another if reads and builds back', async () => {
		const { read, rebuilt } = await ifOf('if x { a() } else if y { }');
		expect(read.alternative).toMatchObject([{ $path: 'statement.if', condition: 'y' }]);
		expect(rebuilt).toBe('ifx{a()}elseify{}');
	});
});
