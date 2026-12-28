import { describe, expect, it } from 'vitest';
import { loadLanguageForGrammar, treeParser, upstreamLanguageOf, type ParserLanguage } from '../validate/common.ts';

function read(language: ParserLanguage, text: string): { hasError: boolean; tree: string } {
	using parser = treeParser(language);
	using tree = parser.parse(text);
	return { hasError: tree.root.hasError, tree: tree.root.toString() };
}

const upstream = await upstreamLanguageOf('rust');
const ours = await loadLanguageForGrammar('rust');

describe('a block comment is read character by character, and not by the low byte of each', () => {
	it.each(['fn f() { /*是个*/ }', 'fn f() { /*是*/ }', '/** 个是 */ fn f() {}', '/*! 个是 */ fn f() {}'])('reads %j, which upstream refuses', (text) => {
		expect(read(upstream, text).hasError).toBe(true);
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain('(block_comment');
	});

	it.each(['/* a /* b */ c */ fn f() {}', '/***/ fn f() {}', '/**/ fn f() {}', '/*é*/ fn f() {}'])('leaves %j as upstream reads it', (text) => {
		expect(read(upstream, text).hasError).toBe(false);
		expect(read(ours, text).hasError).toBe(false);
	});
});

describe('a name after `1.` is a method of the integer', () => {
	it.each(['fn f() { 1._x(); }', 'fn f() { 1.是(); }'])('reads %j as a call', (text) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain('(call_expression');
		expect(branch.tree).not.toContain('float');
	});

	it.each(['fn f() { 1.; }', 'fn f() { 1.0; }', 'fn f() { 1.0_f32; }', 'fn f() { 1_0.5_0; }', 'fn f() { 1.max(2); }', 'fn f() { 0..1; }'])('leaves %j as upstream reads it', (text) => {
		expect(read(upstream, text).hasError).toBe(false);
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree.includes('float')).toBe(read(upstream, text).tree.includes('float'));
	});
});
