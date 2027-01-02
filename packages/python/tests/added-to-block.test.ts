import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

describe.each(engines)('a built statement behind an edited block ($nodeStorage storage)', ({ engine }) => {
	const made = () => engine.build.returnStatement('p');

	/** `source` parsed, `edit` made on the block of its first definition, and a built statement put behind that definition. */
	const printed = (source: string, edit: (items: any[]) => void): string => {
		const root = engine.parse(source) as any;
		root.statements()[0].body().$update((draft: any) => edit(draft.block));
		root.$update((draft: any) => void draft.statements.splice(1, 0, made()));
		return String(root.$render()).replace(/\n+/g, '\n');
	};

	it.each([
		{ edit: 'adds its statement again', block: ['b'], apply: (items: any[]) => void items.splice(1, 0, items[0]), lines: ['b', 'b'] },
		{ edit: 'adds a built statement', block: ['b'], apply: (items: any[]) => void items.push(made()), lines: ['b', 'return p'] },
		{ edit: 'puts a built statement first', block: ['b'], apply: (items: any[]) => void items.unshift(made()), lines: ['return p', 'b'] },
		{ edit: 'replaces its statement', block: ['b'], apply: (items: any[]) => void (items[0] = made()), lines: ['return p'] },
		{ edit: 'removes one of two', block: ['b', 'c'], apply: (items: any[]) => void items.pop(), lines: ['b'] },
		{ edit: 'removes its only statement', block: ['b'], apply: (items: any[]) => void items.pop(), lines: [] },
		{ edit: 'reverses two', block: ['b', 'c'], apply: (items: any[]) => void items.reverse(), lines: ['c', 'b'] },
		{ edit: 'changes nothing', block: ['b'], apply: () => {}, lines: ['b'] }
	])('stays in column 0 where the edit $edit', ({ block, apply, lines }) => {
		const body = (items: string[]) => items.map((line) => `  ${line}\n`).join('');
		expect(printed(`def a():\n${body(block)}x\n`, apply)).toBe(`def a():\n${body(lines)}return p\nx\n`);
	});

	it('stays in column 0 behind a class whose method got a statement', () => {
		const root = engine.parse('class A:\n  def f(self):\n    b\n  def g(self):\n    c\nx\n') as any;
		const method = root.statements()[0].body().blockClassDeclaration()[0];
		method.body().$update((draft: any) => void draft.block.push(made()));
		root.$update((draft: any) => void draft.statements.splice(1, 0, made()));
		expect(String(root.$render()).replace(/\n+/g, '\n')).toBe('class A:\n  def f(self):\n    b\n    return p\n  def g(self):\n    c\nreturn p\nx\n');
	});

	it('starts a statement added behind an emptied nested block at the depth of its own block', () => {
		const root = engine.parse('def a():\n  if q:\n    b\n  c\nx\n') as any;
		root.statements()[0].body().$update((draft: any) => {
			draft.block[0].consequence.block.pop();
			draft.block.splice(1, 0, made());
		});
		expect(String(root.$render()).replace(/\n+/g, '\n')).toBe('def a():\n  if q:\n  return p\n  c\nx\n');
	});
});

describe.each(engines)('a built statement behind a block whose sides changed ($nodeStorage storage)', ({ engine }) => {
	const made = () => engine.build.returnStatement('p');
	const SOURCE = 'if a:\n    x = 1\n    foo()\nb\n';

	/** `edit` made on the block of the first statement, and a built statement put behind that statement. */
	const printed = (edit: (block: any) => void): string => {
		const root = engine.parse(SOURCE) as any;
		edit(root.statements()[0].consequence());
		root.$update((draft: any) => void draft.statements.splice(1, 0, made()));
		return String(root.$render());
	};

	it.each([
		{ edit: 'adds a leading comment', apply: (block: any) => block.$update((draft: any) => void draft.$trivia.leading.push('# c')), expected: 'if a: # c\n    x = 1\n    foo()\nreturn p\nb\n' },
		{ edit: 'adds a trailing comment', apply: (block: any) => block.$update((draft: any) => void draft.$trivia.trailing.push('# c')), expected: 'if a:\n    x = 1\n    foo() # c\nreturn p\nb\n' }
	])('stays in column 0 where the edit $edit', ({ apply, expected }) => {
		expect(printed(apply)).toBe(expected);
	});
});
