import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

const engine = await sharedEngine(() => createEngine(go));
const kinds = engine.kinds;
const ir = engine.build;
const statement = (name: string) => ir.expressionStatement({ expression: { $type: kinds.Identifier, text: name } as never });

type List = Iterable<unknown> & { $with: { items(...items: unknown[]): { $render(): string } } };

describe.each(['object', 'arena'] as const)('a Go statement list rebuilt with its own items (%s storage)', (nodeStorage) => {
	it.each([
		['a() /* t\n m */ /* c */\n\n\tb()', 'a() /* t\n m */ /* c */\n\nb()\n'],
		['a()\n\n\t// c\n\tb()', 'a()\n\n// c\nb()\n'],
		['a()\n\tb()', 'a()\nb()\n']
	])('keeps its comments and blank lines: %j', async (statements, expected) => {
		using separate = await createEngine(go, { nodeStorage });
		const [list] = separate.parse(`package p\n\nfunc f() {\n\t${statements}\n}\n`).$query().$descendants.ofType(kinds.StatementList) as Iterable<List>;
		expect(list!.$with.items(...list!).$render()).toBe(expected);
	});
});

describe('a Go statement list', () => {
	it('built, writes one newline between statements', () => {
		expect(ir.statementList(statement('a'), statement('b')).$render!()).toBe('a\nb');
	});

	it('built with the line-break terminator as its separator, writes one newline, not the kind name', () => {
		expect(ir.statementList({ separator: kinds.SourceFileText }, statement('a'), statement('b')).$render!()).toBe('a\nb');
	});

	it.each([
		['package p\n\nfunc f() {\n\ta()\n\tb()\n}\n', 'a()\nb()\n'],
		['package p\n\nfunc f() {\n\ta()\n\n\tb()\n}\n', 'a()\n\nb()\n']
	])('parsed, keeps its source, the line break after its last statement included: %j', (source, statements) => {
		const tree = engine.parse(source);
		expect(tree.$render!()).toBe(source);
		const [list] = [...tree.$query().$descendants.ofType(kinds.StatementList)];
		expect(list!.$render!()).toBe(statements);
	});
});
