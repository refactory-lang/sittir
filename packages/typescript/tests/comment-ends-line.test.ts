import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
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

	it('goes past the `)` and the `;` behind the last argument', () => {
		writes(statement(called('f', build.identifier('a'), noted('b', '// c'))), 'f(a, b()); // c\n');
	});

	it('goes past a `,`, and stays there when a value follows', () => {
		writes(statement(called('f', noted('a', '// c'), build.identifier('b'))), 'f(a(), // c\nb);');
	});

	it('goes past the `;` behind a returned value', () => {
		writes(build.returnStatement(noted('x', '// c') as never), 'return x(); // c\n');
	});

	it('goes past the end of every node around the one it was set in', () => {
		writes(statement(called('g', called('f', noted('b', '// c')))), 'g(f(b())); // c\n');
	});

	it('goes past the `]` of an array', () => {
		writes(statement(build.array(noted('a', '// c') as never)), '[a()]; // c\n');
	});

	it('goes out of an empty argument list', () => {
		const empty = build.arguments().$trivia.with({ inner: ['// c'] as never });
		writes(statement(build.callExpression.call({ callee: build.identifier('f'), arguments: empty as never })), 'f(); // c\n');
	});

	it('keeps two on one value apart, each ending its own line', () => {
		writes(statement(called('f', noted('b', '// c1', '// c2'))), 'f(b()); // c1\n// c2\n');
	});

	it('goes past the `;` copied from the source around an edited value', () => {
		const returned = ts.parse('return x;\n').statements()[0] as unknown as { $with: { expression(value: unknown): unknown } };
		writes(returned.$with.expression(noted('y', '// c')), 'return y(); // c\n');
	});

	it('leaves a block comment on the same value where it is', () => {
		writes(statement(called('f', noted('a', '/* k */', '// c'))), 'f(a() /* k */); // c\n');
	});

	it('takes the line break put after it along', () => {
		writes(statement(called('f', noted('a', '// c', '\n'))), 'f(a()); // c\n');
	});

	it('goes ahead of a comment that already ends the line of a copied piece', () => {
		const returned = ts.parse('return x; // old\n').statements()[0] as unknown as { $with: { expression(value: unknown): unknown } };
		writes(returned.$with.expression(noted('y', '// c')), 'return y(); // c\n// old\n');
	});

	it('stays where the next text closes nothing', () => {
		writes(statement(build.binaryExpression({ left: noted('a', '// c') as never, operator: '+', right: build.identifier('b') })), 'a() // c\n+ b;');
	});

	it('stays before the `}` of a template substitution', () => {
		writes(template(noted('a', '// c')), '`${a() // c\n}`;');
	});

	it('goes past a `)` inside a substitution and stops before its `}`', () => {
		writes(template(called('f', noted('a', '// c'))), '`${f(a()) // c\n}`;');
	});
});
