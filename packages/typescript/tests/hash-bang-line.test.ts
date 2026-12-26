// A hash-bang line ends only at a line break, so whatever follows it starts a
// new line: from a factory-built program, and from a parsed one whose
// hash-bang is still a coordinate when a statement is replaced.
import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@sittir/common';

const ts = await createEngine(typescript);
const tsStrict = await createEngine(typescript, { api: 'strict' });

const letX = (value: string) =>
	tsStrict.build.lexicalDeclaration({
		kind: ts.kinds.LetKeyword,
		declarators: [tsStrict.build.variableDeclarator.plain({ name: tsStrict.build.identifier('x'), value: tsStrict.build.number(value) })]
	});

describe('hash_bang_line', () => {
	it('breaks the line after a built hash-bang, and the text reparses to the same program', () => {
		const text = tsStrict.build.program({ shebang: tsStrict.build.hashBangLine('/usr/bin/env node'), statements: [letX('1')] }).$render();
		expect(text).toBe('#!/usr/bin/env node\nlet x = 1;\n');
		const reparsed = ts.parse(text);
		expect(reparsed.shebang()?.$render()).toBe('#!/usr/bin/env node\n');
		expect(reparsed.statements()).toHaveLength(1);
	});

	it('breaks the line after a read hash-bang when the statement after it is rebuilt', () => {
		const program = tsStrict.parse('#!/usr/bin/env node\nlet x = 1;\n');
		const rebuilt = program.$with.statements(letX('2'));
		expect(rebuilt.$render()).toBe('#!/usr/bin/env node\nlet x = 2;\n');
		expect(ts.render(rebuilt).toString()).toBe(rebuilt.$render());
	});

	describe.each(['object', 'arena'] as const)('a comment written behind it, in %s storage', (nodeStorage) => {
		it.each([
			['/* c */', '\n'],
			['// c', '\n'],
			['/* c */', '\r\n'],
			['// c', '\r\n']
		] as const)('starts a line of its own: %s in a file whose lines end in %j', async (comment, newline) => {
			using engine = await createEngine(typescript, { nodeStorage, render: { layout: { newline } } });
			const program = engine.parse(['#!/usr/bin/env node', 'let x = 1;', ''].join(newline));
			program.shebang()!.$update((draft) => {
				draft.$trivia.with({ trailing: [comment] });
			});
			const text = String(engine.render(program));
			expect(text).toBe(['#!/usr/bin/env node', comment, 'let x = 1;', ''].join(newline));
			expect(String(engine.parse(text).shebang()!.content()).trimEnd()).toBe('/usr/bin/env node');
		});
	});
});
