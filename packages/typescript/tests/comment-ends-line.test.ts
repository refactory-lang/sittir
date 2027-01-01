import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

const storages = {
	object: await sharedEngine(() => createEngine(typescript, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(typescript, { nodeStorage: 'arena' }))
};

describe.each(Object.entries(storages))('a comment that ends its line, in %s storage', (_, ts) => {
	const { build } = ts;
	const called = (name: string, ...values: unknown[]) => build.callExpression.call({ callee: build.identifier(name), arguments: build.arguments(...(values as never[])) });
	const noted = (name: string, ...comments: string[]) => called(name).$trivia.with({ trailing: comments as never });
	const statement = (value: unknown) => build.expressionStatement(value as never);
	const template = (value: unknown) => statement(build.templateString(build.templateSubstitution(value as never)));

	/** The output, pinned exactly, and read back with no `ERROR`. */
	const writes = (node: unknown, expected: string): void => {
		const out = String((node as { $render(): string }).$render());
		expect(out).toBe(expected);
		expect(ts.parse(out).$errors).toEqual([]);
	};

	it('goes past a `,`, and stays there when a value follows', () => {
		writes(statement(called('f', noted('a', '// c'), build.identifier('b'))), 'f(a(), // c\nb);');
	});

	it('goes past the `;` behind a returned value', () => {
		writes(build.returnStatement(noted('x', '// c') as never), 'return x(); // c\n');
	});

	it('goes past the `;` copied from the source around an edited value', () => {
		const returned = ts.parse('return x;\n').statements()[0] as unknown as { $with: { expression(value: unknown): unknown } };
		writes(returned.$with.expression(noted('y', '// c')), 'return y(); // c\n');
	});

	it('goes ahead of a comment that already ends the line of a copied piece', () => {
		const returned = ts.parse('return x; // old\n').statements()[0] as unknown as { $with: { expression(value: unknown): unknown } };
		writes(returned.$with.expression(noted('y', '// c')), 'return y(); // c\n// old\n');
	});

	it('keeps two on one value apart, each ending its own line', () => {
		writes(build.returnStatement(noted('x', '// c1', '// c2') as never), 'return x(); // c1\n// c2\n');
	});

	it('leaves a block comment on the same value where it is', () => {
		writes(build.returnStatement(noted('x', '/* k */', '// c') as never), 'return x() /* k */; // c\n');
	});

	it('takes the line break put after it along', () => {
		writes(build.returnStatement(noted('x', '// c', '\n') as never), 'return x(); // c\n');
	});

	it.each([
		['behind the last argument', () => statement(called('f', build.identifier('a'), noted('b', '// c'))), 'f(a, b() // c\n);'],
		['behind an element of an array', () => statement(build.array(noted('a', '// c') as never)), '[a() // c\n];'],
		['inside an empty argument list', () => statement(build.callExpression.call({ callee: build.identifier('f'), arguments: build.arguments().$trivia.with({ inner: ['// c'] as never }) as never })), 'f(// c\n);'],
		['inside an empty array', () => statement(build.array().$trivia.with({ inner: ['// c'] as never })), '[// c\n];'],
		['inside an empty object', () => statement(build.parenthesizedExpression(build.object().$trivia.with({ inner: ['// c'] as never }) as never)), '({// c\n});'],
		['as two inside an empty array', () => statement(build.array().$trivia.with({ inner: ['// a', '// c'] as never })), '[// a\n// c\n];'],
		['before the `}` of a template substitution', () => template(noted('a', '// c')), '`${a() // c\n}`;'],
		['before a `)` inside a substitution', () => template(called('f', noted('a', '// c'))), '`${f(a() // c\n)}`;'],
		['before an operator', () => statement(build.binaryExpression({ left: noted('a', '// c') as never, operator: '+', right: build.identifier('b') })), 'a() // c\n+ b;']
	])('stays where it was set %s', (_, built, expected) => {
		writes(built(), expected);
	});

	it.each([
		['x = (a) => b;\n', 'x = (a // c\n) => b;\n'],
		['x = async (a) => b;\n', 'x = async (a // c\n) => b;\n'],
		['f(a) as T;\n', 'f(a // c\n) as T;\n'],
		['f(a) satisfies T;\n', 'f(a // c\n) satisfies T;\n'],
		['f(a)!;\n', 'f(a // c\n)!;\n'],
		['(a)++;\n', '(a // c\n)++;\n']
	])('stays inside the `)` of %j, behind which the line may not end', (source, expected) => {
		const root = ts.parse(source);
		const a = [...root.$query().$descendants.ofType(ts.kinds.Identifier)].find((node) => typeof node === 'object' && node.$text() === 'a') as unknown as { $update(edit: (draft: { $trivia: { trailing: unknown[] } }) => void): void };
		a.$update((draft) => void draft.$trivia.trailing.push('// c'));
		writes(root, expected);
	});
});
