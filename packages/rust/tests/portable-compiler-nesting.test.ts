import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [slot: string]: unknown };

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('rust reads nest as syn nests them, and build back, in %s storage', (_, engine) => {
	const runtime = portableRuntime(engine);
	const fileOf = async (source: string): Promise<readonly Read[]> => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		return ((await runtime).read(parsed as never) as { statements: readonly Read[] }).statements;
	};
	const bodyOf = async (source: string): Promise<Read> => ((await fileOf(`fn f() { ${source} }`))[0]!.statements as readonly Read[])[0]!;
	const buildsBack = async (source: string): Promise<void> => {
		const { read, build } = await runtime;
		const rebuilt = String(engine.render(build(read(engine.parse(source) as never) as never) as never));
		expect((engine.parse(rebuilt) as { $errors: readonly unknown[] }).$errors).toHaveLength(0);
		expect(withoutSpace(rebuilt)).toBe(withoutSpace(source));
	};

	it.each([
		['if a { b } else { c }', { $path: 'statement.if', condition: 'a', trailingExpression: 'b', alternative: [{ $path: 'statement.block', trailingExpression: 'c' }] }],
		[
			'if a { b } else if c { d } else { e }',
			{
				$path: 'statement.if',
				trailingExpression: 'b',
				alternative: [{ $path: 'statement.if', condition: 'c', trailingExpression: 'd', alternative: [{ $path: 'statement.block', trailingExpression: 'e' }] }]
			}
		]
	])("an else holds its block, or the else-if's if, in the if's alternative: %s", async (source, read) => {
		expect(await bodyOf(source)).toMatchObject(read);
		await buildsBack(`fn f() { ${source} }`);
	});

	it('a for loop reads its target and iterable', async () => {
		const statement = await bodyOf('for x in xs { a(); }');
		expect(statement).toMatchObject({ $path: 'statement.loop.for_each', target: 'x', iterable: 'xs' });
		expect(statement).not.toHaveProperty('left');
		await buildsBack('fn f() { for x in xs { a(); } }');
	});

	it.each([
		['S { a: p, .. } => 0,', { $path: 'pattern.expression.call.construct', type: 'S', fields: [{ $path: 'pattern.element.struct.field', member: 'a', pattern: 'p' }, '..'] }],
		['T(a, b) => 1,', { $path: 'pattern.expression.call.construct', type: 'T', arguments: ['a', 'b'] }]
	])('a struct or tuple struct pattern is a construction pattern: %s', async (arm, pattern) => {
		const source = `match s { ${arm} _ => 2 }`;
		expect(await bodyOf(source)).toMatchObject({ arms: [{ pattern }, {}] });
		await buildsBack(`fn f() { ${source} }`);
	});
});
