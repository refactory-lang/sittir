// Trivia text is resolved one item at a time. Text spelled in full is the
// comment kind it opens as; any other text is the default comment kind's,
// as its content.
import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const engine = await createEngine(typescript);
const ir = engine.build;
const statement = () => ir.expressionStatement(ir.identifier('x'));

describe('trivia given as text', () => {
	it('builds the kind the text opens as', () => {
		expect(statement().$trivia.with({ trailing: ['/* x */'] }).$render()).toBe('x; /* x */');
		expect(statement().$trivia.with({ trailing: ['// x'] }).$render()).toBe('x; // x\n');
		expect(statement().$trivia.with({ trailing: ['/** doc */'] }).$render()).toBe('x; /** doc */');
	});

	it('builds the kind\'s node, with the content between its affixes', () => {
		const built = (text: string) => {
			const [entry] = statement().$trivia.with({ trailing: [text] }).$trivia.trailing();
			if (entry === undefined || !engine.is.comment(entry)) throw new Error(`${text} did not build a comment`);
			return [entry.$type, entry.content()];
		};
		expect(built('/* x */')).toEqual([engine.kinds.CommentBlock, ' x ']);
		expect(built('// x')).toEqual([engine.kinds.CommentLine, ' x']);
	});

	it('takes any other text as the content of the default comment kind', () => {
		expect(statement().$trivia.with({ trailing: [' x'] }).$render()).toBe('x; // x\n');
		expect(statement().$trivia.with({ trailing: ['/* unterminated'] }).$render()).toBe('x; ///* unterminated\n');
	});

	it('resolves each item of a call on its own', () => {
		expect(statement().$trivia.with({ trailing: ['// a', '/* b */', ' c'] }).$render()).toBe('x; // a\n/* b */ // c\n');
		expect(statement().$trivia.with({ leading: ['/* b */', ir.comment.line(' n')] }).$render()).toBe('/* b */ // n\nx;');
	});
});
