import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path?: string; readonly [slot: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

const cased = (pattern: string) => `match x:\n    case ${pattern}:\n        pass\n`;
const parenthesized = (pattern: unknown) => ({ $path: 'pattern.expression.parenthesized', pattern });

describe.each(['arena', 'object'] as const)('a python pattern in parentheses, %s storage', (storage) => {
	const engine = engines[storage];
	const statementOf = async (source: string) => {
		const runtime = await portableRuntime(engine);
		const read = runtime.read(engine.parse(source, { errors: 'throw' }) as never) as { readonly statements: readonly Read[] };
		return { runtime, read, statement: read.statements[0]! };
	};
	const caseOf = async (pattern: string) => {
		const { statement } = await statementOf(cased(pattern));
		return (statement.arms as readonly Read[])[0]!.pattern;
	};
	const captured = (name: string) => ({ $path: 'identifier.qualified', name });

	it('reads the parentheses of a case pattern as parentheses, never as a tuple', async () => {
		expect(await caseOf('(x)')).toEqual(parenthesized(captured('x')));
		expect(await caseOf('((x))')).toEqual(parenthesized(parenthesized(captured('x'))));
		expect(await caseOf('(1 | 2)')).toMatchObject(parenthesized({ $path: 'pattern.expression.binary.logical.or' }));
	});

	it('reads a tuple where a comma makes one, and where nothing is between the parentheses', async () => {
		expect(await caseOf('(x,)')).toMatchObject({ $path: 'pattern.expression.collection.tuple', elements: [captured('x')] });
		expect(await caseOf('(x, y)')).toMatchObject({ $path: 'pattern.expression.collection.tuple', elements: [captured('x'), captured('y')] });
		expect(await caseOf('()')).toMatchObject({ $path: 'pattern.expression.collection.tuple', elements: [] });
	});

	it.each([
		['an assignment', '(a) = 1\n', 'name', 'a'],
		['an assignment to a member', '(a.b) = 1\n', 'name', { $path: 'expression.member' }],
		['an annotated assignment', '(a): int = 1\n', 'name', 'a'],
		['an augmented assignment', '(a) += 1\n', 'left', 'a'],
		['a for loop', 'for (a) in x:\n    pass\n', 'target', 'a']
	])('reads the parenthesized target of %s', async (_, source, slot, target) => {
		const { statement } = await statementOf(source);
		expect(statement[slot]).toMatchObject(parenthesized(target));
	});

	it('reads a parenthesized item of a bare tuple target', async () => {
		const { statement } = await statementOf('(a), b = c\n');
		expect(statement.name).toMatchObject({ $path: 'pattern.expression.collection.tuple.bare', elements: [parenthesized('a'), 'b'] });
	});

	it.each(['(*a) = c\n', '(*a), b = c\n', cased('(*x)')])('rejects %j, a star outside a sequence', async (source) => {
		await expect(statementOf(source)).rejects.toThrow();
	});

	it.each(['with f() as (a):\n    pass\n', 'del (a)\n'])('accepts %j, as CPython does', async (source) => {
		await expect(statementOf(source)).resolves.toBeDefined();
	});

	it('keeps the comma of a one-item case tuple, since without it the pattern matches any value', async () => {
		const { runtime, read } = await statementOf(cased('(x,)'));
		expect(String(engine.render(runtime.build(read as never) as never))).toBe(cased('(x,)'));
		const built = runtime.build({ $path: 'statement.match', subject: 'x', arms: [{ $path: 'clause.case.match', pattern: { $path: 'pattern.expression.collection.tuple', elements: [captured('x')] }, statements: ['pass'] }] } as never);
		expect(String(engine.render(built as never))).toBe(cased('(x,)'));
	});

	it.each([
		cased('(x)'),
		cased('(1 | 2)'),
		'(a) = 1\n',
		'(a,) = b\n',
		'(a) += 1\n',
		'(a), b = c\n',
		'(a): int = 1\n',
		'for (a) in x:\n    pass\n',
		'[a for (a) in x]\n',
		'with f() as (a):\n    pass\n',
		'del (a)\n'
	])('builds %j back from its read', async (source) => {
		const { runtime, read } = await statementOf(source);
		expect(String(engine.render(runtime.build(read as never) as never))).toBe(source);
	});
});
