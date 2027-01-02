import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const storages = {
	object: await sharedEngine(() => createEngine(rust, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(rust, { nodeStorage: 'arena' }))
};

describe.each(Object.entries(storages))('a comment that ends its line, in %s storage', (_, rs) => {
	const { build } = rs;
	const called = (name: string, ...values: unknown[]) => build.callExpression({ function: build.identifier(name), arguments: build.arguments({ elements: values as never }) } as never);
	const noted = (name: string, comment: unknown) => called(name).$trivia.with({ trailing: [comment] as never });
	const printed = (node: unknown): string => String((node as { $render(): string }).$render());
	const after = (comment: unknown) => printed(called('f', build.identifier('a'), noted('b', comment)));

	it('goes past the `)` behind the last argument', () => {
		expect(after('// c')).toBe('f(a, b()) // c\n');
		expect(after('//')).toBe('f(a, b()) //\n');
		expect(after(build.lineComment.extraSlashes('// d'))).toBe('f(a, b()) //// d\n');
	});

	it('stays inside an empty argument list, which it is all that holds', () => {
		const empty = build.arguments({ elements: [] as never }).$trivia.with({ inner: ['// c'] } as never);
		expect(printed(build.callExpression({ function: build.identifier('f'), arguments: empty } as never))).toBe('f(// c\n)');
	});

	it('stays where it is as a doc comment, which documents what follows it', () => {
		expect(after(build.lineComment.docOuter(' d'))).toBe('f(a, b() /// d\n)');
		expect(after(build.lineComment.docInner(' d'))).toBe('f(a, b() //! d\n)');
	});

	it('stays where a doc comment that was parsed is set again', () => {
		const parsed = rs.parse('fn f() {\n    g(); /// d\n}\n') as unknown as { statements(): { body(): { statements(): { $trivia: { trailing(): unknown[] } }[] } }[] };
		const [doc] = parsed.statements()[0]!.body().statements()[0]!.$trivia.trailing();
		expect(after(doc)).toBe('f(a, b() /// d\n)');
	});

	it('stays beside its item in a copied list with a line for each', () => {
		const parsed = rs.parse('fn f() {\n    send(\n        alpha,\n        beta,\n    );\n}\n');
		const beta = parsed.$query().$descendants.ofType(rs.kinds.Identifier).at(3) as unknown as { $update(edit: (draft: { $trivia: { trailing: unknown[] } }) => void): void };
		beta.$update((draft) => void draft.$trivia.trailing.push('// c'));
		expect(String(parsed.$render())).toBe('fn f() {\n    send(\n        alpha,\n        beta, // c\n    );\n}\n');
	});

	it('counts nothing toward the line width once it is held', () => {
		const call = called('send', build.identifier('alpha'), noted('b', '// a comment far longer than the width'));
		expect(rs.render(call as never, { layout: { width: 24 } }).toString()).toBe('send(alpha, b()) // a comment far longer than the width\n');
	});

	it('stays on its line where the statement behind it is replaced', () => {
		const root = rs.parse('fn f() {\n    x = a;\n    y = b;\n}\n') as any;
		const named = [...root.$query().$descendants.ofType(rs.kinds.Identifier)].find((node: any) => node.$text() === 'a') as any;
		named.$update((draft: any) => void draft.$trivia.trailing.push('// c'));
		root.statements()[0].body().$update((draft: any) => void (draft.statements[1] = build.expressionStatement(build.identifier('n'))));
		expect(String(root.$render())).toBe('fn f() {\n    x = a; // c\n    n;\n}\n');
	});
});
