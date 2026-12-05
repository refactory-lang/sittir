import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [slot: string]: unknown };

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');
const call = (name: string, ...args: unknown[]) => ({ $path: 'expression.call', function: name, arguments: args });

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('typescript reads nest as tsc nests them, and build back, in %s storage', (_, engine) => {
	const runtime = portableRuntime(engine);
	const statementOf = async (source: string): Promise<Read> => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		return ((await runtime).read(parsed as never) as { statements: readonly Read[] }).statements[0]!;
	};
	const buildsBack = async (source: string): Promise<void> => {
		const { read, build } = await runtime;
		const rebuilt = String(engine.render(build(read(engine.parse(source) as never) as never) as never));
		expect((engine.parse(rebuilt) as { $errors: readonly unknown[] }).$errors).toHaveLength(0);
		expect(withoutSpace(rebuilt)).toBe(withoutSpace(source));
	};

	it.each([
		[
			'if (a) { b(); } else { c(); }',
			{ $path: 'statement.if', statements: [call('b')], alternative: [call('c')] }
		],
		[
			'if (a) { b(); } else if (c) { d(); } else { e(); }',
			{ $path: 'statement.if', statements: [call('b')], alternative: [{ $path: 'statement.if', statements: [call('d')], alternative: [call('e')] }] }
		]
	])('an else holds its statements in the if\'s alternative, an else-if the nested if: %s', async (source, read) => {
		const statement = await statementOf(source);
		expect(statement).toMatchObject(read);
		expect(statement).not.toHaveProperty('alternative.$path');
		await buildsBack(source);
	});

	it('a finally holds its statements in the try\'s finalizer', async () => {
		const source = 'try { a(); } catch (e) { b(); } finally { c(); }';
		expect(await statementOf(source)).toMatchObject({ $path: 'statement.try', statements: [call('a')], handlers: [{ $path: 'clause.catch', name: 'e' }], finalizer: [call('c')] });
		await buildsBack(source);
	});

	it.each([
		['for (const k of m) { f(k); }', { $path: 'statement.loop.for_each', target: { $path: 'declaration.variable.constant', name: 'k' }, iterable: 'm', statements: [call('f', 'k')] }],
		['for (let k of m) { f(k); }', { $path: 'statement.loop.for_each', target: { $path: 'declaration.variable.reassignable', name: 'k' }, iterable: 'm' }],
		['for (k of m) { f(k); }', { $path: 'statement.loop.for_each', target: 'k', iterable: 'm' }],
		['for (k in m) { f(k); }', { $path: 'statement.loop.for_each.enumerate', target: 'k', iterable: 'm' }],
		['for (const k in m) { f(k); }', { $path: 'statement.loop.for_each.enumerate', target: { $path: 'declaration.variable.constant', name: 'k' }, iterable: 'm' }]
	])('a for-each loop reads its target and iterable, and for…in enumerates: %s', async (source, read) => {
		const statement = await statementOf(source);
		expect(statement).toMatchObject(read);
		expect(statement).not.toHaveProperty('header');
		await buildsBack(source);
	});

	it('a switch case holds its labels, each the expression itself, and default is a text label', async () => {
		const source = 'switch (x) { case 1: f(); case 2: case 3: g(); break; default: h(); }';
		const integer = (n: number) => ({ $path: 'literal.number.integer', $value: n });
		expect(await statementOf(source)).toMatchObject({
			$path: 'statement.switch',
			cases: [
				{ $path: 'clause.case.switch', labels: [integer(1)], statements: [call('f')] },
				{ $path: 'clause.case.switch', labels: [integer(2)] },
				{ $path: 'clause.case.switch', labels: [integer(3)], statements: [call('g'), { $path: 'statement.break' }] },
				{ $path: 'clause.case.switch', labels: ['default'], statements: [call('h')] }
			]
		});
		await buildsBack(source);
	});
});
