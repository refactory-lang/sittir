import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path: string; readonly [slot: string]: unknown };

const integer = (n: number) => ({ $path: 'literal.number.integer', $value: n });

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))("python reads nest as python's ast nests them, and build back, in %s storage", (_, engine) => {
	const runtime = portableRuntime(engine);
	const statementOf = async (source: string): Promise<Read> => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		return ((await runtime).read(parsed as never) as { statements: readonly Read[] }).statements[0]!;
	};
	const buildsBack = async (source: string): Promise<void> => {
		const { read, build } = await runtime;
		expect(String(engine.render(build(read(engine.parse(source) as never) as never) as never))).toBe(source);
	};

	it.each([
		[
			'if a:\n    b\nelif c:\n    d\nelse:\n    e\n',
			{ $path: 'statement.if', condition: 'a', statements: ['b'], alternative: [{ $path: 'statement.if', condition: 'c', statements: ['d'], alternative: ['e'] }] }
		],
		['if a:\n    b\nelse:\n    c\n', { $path: 'statement.if', condition: 'a', statements: ['b'], alternative: ['c'] }],
		['for x in xs:\n    a\nelse:\n    b\n', { $path: 'statement.loop.for_each', statements: ['a'], alternative: ['b'] }],
		['while a:\n    b\nelse:\n    c\n', { $path: 'statement.loop.while', statements: ['b'], alternative: ['c'] }],
		['try:\n    a\nexcept E:\n    b\nelse:\n    c\nfinally:\n    d\n', { $path: 'statement.try', statements: ['a'], handlers: [{ $path: 'clause.catch', type: 'E' }], alternative: ['c'], finalizer: ['d'] }]
	])("an else holds its statements in its holder's alternative, and an elif is the alternative's if: %j", async (source, read) => {
		const statement = await statementOf(source);
		expect(statement).toMatchObject(read);
		expect(statement).not.toHaveProperty('alternatives');
		await buildsBack(source);
	});

	it('a finally holds its statements in the try\'s finalizer', async () => {
		const source = 'try:\n    a\nfinally:\n    b\n';
		expect(await statementOf(source)).toMatchObject({ $path: 'statement.try', statements: ['a'], finalizer: ['b'] });
		await buildsBack(source);
	});

	it('a with statement lists its resources, each a value and its target', async () => {
		const source = 'with open(f) as fh, g():\n    a\n';
		const statement = await statementOf(source);
		expect(statement).toMatchObject({
			$path: 'statement.resource',
			resources: [
				{ $path: 'element.resource', value: { $path: 'expression.call', callee: 'open', arguments: ['f'] }, target: 'fh' },
				{ $path: 'element.resource', value: { $path: 'expression.call', callee: 'g', arguments: [] } }
			],
			statements: ['a']
		});
		expect(statement).not.toHaveProperty('withClause');
		await buildsBack(source);
	});

	it.each([
		['assert x > 0, "m"\n', { $path: 'statement.assert', condition: { $path: 'expression.binary.comparison.greater', left: 'x' }, message: { $path: 'literal.string' } }],
		['assert x\n', { $path: 'statement.assert', condition: 'x' }]
	])('an assert reads its condition and message: %j', async (source, read) => {
		const statement = await statementOf(source);
		expect(statement).toMatchObject(read);
		expect(statement).not.toHaveProperty('expressions');
		await buildsBack(source);
	});

	it('an assert holds at most a condition and a message, as python allows', () => {
		expect((engine.parse('assert a, b, c\n') as { $errors: readonly unknown[] }).$errors.length).toBeGreaterThan(0);
	});

	it.each([
		['for x in xs:\n    a\n', { $path: 'statement.loop.for_each', target: 'x', iterable: 'xs', statements: ['a'] }],
		['[y for x in xs]\n', { clauses: [{ $path: 'clause.comprehension.for', target: 'x' }] }]
	])('a for loop and a comprehension read their target and iterable: %j', async (source, read) => {
		const statement = await statementOf(source);
		expect(statement).toMatchObject(read);
		expect(JSON.stringify(statement)).not.toMatch(/"left"|"right"/);
		await buildsBack(source);
	});

	it('a class pattern is a construction pattern: positional patterns in arguments, keyword ones in fields', async () => {
		const source = 'match p:\n    case Point(1, x=2):\n        pass\n';
		expect(await statementOf(source)).toMatchObject({
			arms: [
				{
					pattern: {
						$path: 'pattern.expression.call.construct',
						type: { $path: 'identifier.qualified', name: 'Point' },
						arguments: [integer(1)],
						fields: [{ $path: 'pattern.element.struct.field', member: 'x', pattern: integer(2) }]
					}
				}
			]
		});
		await buildsBack(source);
	});
});
