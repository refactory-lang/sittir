import { createEngine } from '@semmetree/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import rust from '../src/index.ts';

const PLAIN_BLOCK = 'BlockCommentRegular';
const PLAIN_LINE = 'LineCommentRegular';

describe.each(['object', 'arena'] as const)('a comment is written as the kind it was built as, in %s storage', (nodeStorage) => {
	let loose: any;
	let strict: any;

	beforeAll(async () => {
		[loose, strict] = await Promise.all([createEngine(rust, { nodeStorage }), createEngine(rust, { nodeStorage, api: 'strict' })]);
	});
	afterAll(() => {
		loose[Symbol.dispose]();
		strict[Symbol.dispose]();
	});

	const formOf = (text: string): string => {
		const root = loose.parse(`fn f() {}\n${text.endsWith('\n') ? text : `${text}\n`}fn g() {}\n`);
		expect(root.$errors).toEqual([]);
		const names = new Map(Object.entries(rust.kinds).map(([name, id]) => [id, name]));
		const comment = root.statements()[1].$trivia.leading()[0];
		const { content } = comment;
		return names.get(content.call(comment)?.$type) ?? 'none';
	};

	it.each([
		['blockComment', '** banner **', '/*** banner ***/', PLAIN_BLOCK],
		['blockComment', '*', '/***/', PLAIN_BLOCK],
		['blockComment', '**', '/****/', PLAIN_BLOCK],
		['blockComment', ' a * b ', '/* a * b */', PLAIN_BLOCK],
		['lineComment', ' x', '// x\n', PLAIN_LINE]
	])('%s takes the plain text %j', (kind, text, written, form) => {
		const regular = strict.build[`${kind}Regular`](text);
		for (const node of [loose.build[kind](text), strict.build[kind](regular)]) expect(String(node.$render())).toBe(written);
		expect(formOf(written)).toBe(form);
	});

	it.each([
		['blockComment', '* x', 'docOuter'],
		['blockComment', '* /', 'docOuter'],
		['blockComment', '! x', 'docInner'],
		['lineComment', '/ x', 'docOuter'],
		['lineComment', '/', 'docOuter'],
		['lineComment', '! x', 'docInner']
	])('the default %s refuses the plain text %j, which would read as %s', (kind, text, other) => {
		const refusal = new RegExp(`starts the way ir\\.${kind}\\.${other} does`);
		expect(() => loose.build[kind](text)).toThrow(refusal);
		expect(() => loose.build[kind]({ content: text })).toThrow(refusal);
		const comment = loose.build[kind](' a');
		expect(() =>
			comment.$update((draft: any) => {
				draft.content = text;
			})
		).toThrow(refusal);
		expect(String(comment.$render())).toBe(String(loose.build[kind](' a').$render()));
	});

	it.each([
		['docOuter', ' x ', '/** x */', 'BlockCommentDocOuter'],
		['docOuter', 'x', '/**x*/', 'BlockCommentDocOuter'],
		['docInner', '* x ', '/*!* x */', 'BlockCommentDocInner'],
		['docInner', '/ x ', '/*!/ x */', 'BlockCommentDocInner'],
		['docInner', '', '/*!*/', 'BlockCommentDocInner']
	])('blockComment.%s takes %j', (form, text, written, kind) => {
		const content = strict.build.blockCommentContent(text);
		for (const node of [loose.build.blockComment[form](text), strict.build.blockComment[form](content)]) expect(String(node.$render())).toBe(written);
		expect(formOf(written)).toBe(kind);
	});

	it.each([['/ x'], [''], ['** x'], ['*'], ['/']])('blockComment.docOuter refuses %j, which would not read as a doc comment', (text) => {
		const refusal = /block_comment_doc_outer: .* cannot follow "\*"/;
		expect(() => loose.build.blockComment.docOuter(text)).toThrow(refusal);
		expect(() => strict.build.blockComment.docOuter(strict.build.blockCommentContent(text))).toThrow(refusal);
	});

	it.each([['x/'], ['/* y */ z/'], ['*/ x']])('no block comment takes %j, which its own delimiters would not hold', (text) => {
		const refusal = /block_comment: content .* cannot sit between "\/\*" and "\*\/"/;
		const content = strict.build.blockCommentContent(text);
		expect(() => loose.build.blockComment(text)).toThrow(refusal);
		expect(() => loose.build.blockComment({ content: text })).toThrow(refusal);
		expect(() => loose.build.blockComment.docInner(text)).toThrow(refusal);
		expect(() => strict.build.blockComment(strict.build.blockCommentRegular(text))).toThrow(refusal);
		expect(() => strict.build.blockComment.docInner(content)).toThrow(refusal);
	});

	it('docOuter refuses a text that opens a comment with its closer', () => {
		const refusal = /block_comment: content "x\/" cannot sit between/;
		expect(() => loose.build.blockComment.docOuter('x/')).toThrow(refusal);
		expect(() => strict.build.blockComment.docOuter(strict.build.blockCommentContent('x/'))).toThrow(refusal);
	});

	it.each([
		[' /* y */', '/* /* y */*/'],
		[' a / b ', '/* a / b */'],
		[' http://a.b/ ', '/* http://a.b/ */']
	])('a block comment takes %j', (text, written) => {
		for (const node of [loose.build.blockComment(text), strict.build.blockComment(strict.build.blockCommentRegular(text))]) expect(String(node.$render())).toBe(written);
		expect(formOf(written)).toBe(PLAIN_BLOCK);
	});

	it('a line comment takes a text that ends in a slash', () => {
		expect(String(loose.build.lineComment(' http://a.b/').$render())).toBe('// http://a.b/\n');
	});

	it('an empty plain comment stays plain', () => {
		expect(String(loose.build.blockComment('').$render())).toBe('/**/');
		expect(formOf('/**/')).toBe('none');
	});
});
