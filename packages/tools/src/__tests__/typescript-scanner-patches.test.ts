import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { languageAt, loadLanguageForGrammar, treeParser, upstreamWasmPath, type ParserLanguage } from '../validate/common.ts';

function read(language: ParserLanguage, text: string): { hasError: boolean; tree: string } {
	using parser = treeParser(language);
	using tree = parser.parse(text);
	return { hasError: tree.root.hasError, tree: tree.root.toString() };
}

const upstreamPath = upstreamWasmPath('typescript');
if (upstreamPath === undefined) throw new Error('no upstream parser for typescript');
const upstream = await languageAt(upstreamPath);
const ours = await loadLanguageForGrammar('typescript');

describe('a line break after `let` starts its binding, not an automatic semicolon', () => {
	it.each(['let\nx = 1;', 'let\n  [a] = b;', 'let\n  { a } = b;'])('reads %j as a lexical declaration', (text) => {
		const branch = read(ours, text);
		expect(branch.hasError).toBe(false);
		expect(branch.tree).toContain('(lexical_declaration');
		expect(branch.tree).not.toContain('(expression_statement');
	});

	it.each(['let\nin y;', 'let\ninstanceof y;', 'let;\nx = 1;', 'let = 1;\n', 'let\n= 1;', 'let\n(a);', 'let\n.a;', 'x = let\n+ 1;'])('leaves %j as upstream reads it', (text) => {
		const before = read(upstream, text);
		const after = read(ours, text);
		expect(after.hasError).toBe(before.hasError);
		expect(after.tree.includes('(lexical_declaration')).toBe(before.tree.includes('(lexical_declaration'));
	});
});

it("refuses the grammar's reserved words as a `let` binding, and no others", () => {
	const typescript = new URL('../../../typescript/', import.meta.url);
	const scanner = readFileSync(new URL('common/scanner.h', typescript), 'utf8');
	const list = /RESERVED_WORDS\[\] = \{([^}]*)\}/.exec(scanner)?.[1] ?? '';
	const grammar: { reserved: { global: { value: string }[] } } = JSON.parse(readFileSync(new URL('.sittir/src/grammar.json', typescript), 'utf8'));
	expect([...list.matchAll(/"(\w+)"/g)].map((match) => match[1]).sort()).toEqual(grammar.reserved.global.map((word) => word.value).sort());
});
