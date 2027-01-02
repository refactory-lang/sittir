import { describe, expect, it } from 'vitest';
import { astStructuralDiff, type AstTolerance } from '../read-render-parse.ts';
import { loadLanguageForGrammar, loadNodeModel, treeParser, type TreeParser, type TSNode } from '../common.ts';

const rustParser = async (): Promise<TreeParser> => treeParser(await loadLanguageForGrammar('rust'));

const GRAMMAR_IDS: Record<string, number> = {
	identifier: 1,
	super: 2,
	type_identifier: 3,
	call_expression: 4,
	new_expression: 5,
	member_expression: 6,
	property_identifier: 7,
	object_type_content: 8,
	property_signature: 9,
	statements: 10,
	source_file_text: 11,
	generic_type: 245,
	generic_type_with_turbofish: 246
};

function node(type: string, text: string, children: TSNode[] = [], grammarType: string = type): TSNode {
	return {
		type,
		grammarType,
		grammarId: GRAMMAR_IDS[grammarType],
		text,
		childCount: children.length,
		isNamed: true,
		child: (i: number) => children[i] ?? null
	} as unknown as TSNode;
}

function anon(text: string): TSNode {
	return { type: text, grammarType: text, grammarId: 0, text, childCount: 0, isNamed: false, child: () => null } as unknown as TSNode;
}

describe('astStructuralDiff tolerates another of a list separator only where asked', () => {
	const list = (separator: string) =>
		node('object_type_content', `a${separator} b`, [node('property_signature', 'a'), anon(separator), node('property_signature', 'b')]);
	const tolerance = (): AstTolerance => ({ listSeparators: { object_type_content: [',', ';'] }, tolerated: [] });

	it('accepts another of the list separators and records it', () => {
		const tolerated = tolerance();
		expect(astStructuralDiff(list(','), list(';'), '', undefined, tolerated)).toBeNull();
		expect(tolerated.tolerated).toEqual(['object_type_content[1]: separator "," ≠ ";"']);
	});

	it('fails a token the list cannot hold as its separator', () => {
		const tolerated = tolerance();
		expect(astStructuralDiff(list(','), list('|'), '', undefined, tolerated)).toBe('object_type_content[1]: anon "," ≠ "|"');
		expect(tolerated.tolerated).toEqual([]);
	});

	it('stays strict without a tolerance', () => {
		expect(astStructuralDiff(list(','), list(';'))).toBe('object_type_content[1]: anon "," ≠ ";"');
	});
});

describe('astStructuralDiff reads two runs of a token that admits only whitespace as one, where the model says so', () => {
	const statements = (terminator: string) =>
		node('statements', `a${terminator}b`, [node('identifier', 'a'), node('source_file_text', terminator), node('identifier', 'b')]);
	const stamped = (kinds: readonly string[]): AstTolerance => ({ listSeparators: {}, tolerated: [], normalized: [], admitsOnlyWhitespace: new Set(kinds) });

	it('accepts another run and records it', () => {
		const tolerance = stamped(['source_file_text']);
		expect(astStructuralDiff(statements('\n\n'), statements('\n'), '', undefined, tolerance)).toBeNull();
		expect(tolerance.normalized).toEqual(['statements[1].source_file_text: whitespace "\\n\\n" ≠ "\\n"']);
	});

	it('stays strict for a kind the model does not stamp', () => {
		expect(astStructuralDiff(statements('\n\n'), statements('\n'), '', undefined, stamped(['identifier']))).toBe('statements[1].source_file_text: text "\\n\\n" ≠ "\\n"');
	});
});

describe("astStructuralDiff reads go's runs of line breaks as one, and nothing wider", () => {
	const compared = async (left: string, right: string): Promise<string | null> => {
		const parser = treeParser(await loadLanguageForGrammar('go'));
		const { admitsOnlyWhitespace } = await loadNodeModel('go');
		using original = parser.parse(left);
		using reparsed = parser.parse(right);
		return astStructuralDiff(original.root, reparsed.root, '', undefined, { listSeparators: {}, tolerated: [], normalized: [], admitsOnlyWhitespace });
	};
	const source = 'package main\n\nconst a = 1\n';

	it('accepts another number of newlines after the package clause', async () => {
		expect(await compared(source, 'package main\nconst a = 1\n')).toBeNull();
	});

	it('fails a package clause that lost its newline', async () => {
		expect(await compared(source, 'package main const a = 1\n')).not.toBeNull();
	});
});

describe('astStructuralDiff compares grammar types, not display names', () => {
	it('two nodes with the same grammar type but different display names are equal', () => {
		const a = node('generic_type', 'a::<b>', [], 'generic_type_with_turbofish');
		const b = node('generic_type_with_turbofish', 'a::<b>', [], 'generic_type_with_turbofish');
		expect(astStructuralDiff(a, b)).toBeNull();
	});

	it('two nodes with different grammar types differ even when the display names match', () => {
		const a = node('generic_type', 'a<b>', [], 'generic_type');
		const b = node('generic_type', 'a<b>', [], 'generic_type_with_turbofish');
		expect(astStructuralDiff(a, b)).toMatch(/grammar type generic_type ≠ generic_type_with_turbofish/);
	});

	it('fails a same-text leaf kind swap: a re-lexed terminal is a regression, not alias noise', () => {
		expect(astStructuralDiff(node('type_identifier', 'T'), node('identifier', 'T'))).toMatch(
			/grammar type type_identifier ≠ identifier/
		);
		expect(astStructuralDiff(node('identifier', 'super'), node('super', 'super'))).toMatch(/grammar type identifier ≠ super/);
	});

	it('fails a kind mismatch on structured nodes, even with identical text', () => {
		const a = node('call_expression', 'f()', [node('identifier', 'f')]);
		const b = node('new_expression', 'f()', [node('identifier', 'f')]);
		expect(astStructuralDiff(a, b)).toMatch(/grammar type call_expression ≠ new_expression/);
	});

	it('compares grammar types at nested depth through the recursion', () => {
		const a = node('member_expression', 'super.x', [node('identifier', 'super'), node('property_identifier', 'x')]);
		const b = node('member_expression', 'super.x', [node('super', 'super'), node('property_identifier', 'x')]);
		expect(astStructuralDiff(a, b)).toMatch(/member_expression\[0\]\.identifier: grammar type identifier ≠ super/);
	});
});

describe('astStructuralDiff compares the text of named leaves', () => {
	it('fails a named leaf whose text changed under the same kind', () => {
		const a = node('call_expression', 'f(x)', [node('identifier', 'x')]);
		const b = node('call_expression', 'f(y)', [node('identifier', 'y')]);
		expect(astStructuralDiff(a, b)).toMatch(/call_expression\[0\]\.identifier: text "x" ≠ "y"/);
	});

	it('fails a candidate that is itself a named leaf whose text changed', () => {
		expect(astStructuralDiff(node('identifier', 'x'), node('identifier', 'y'))).toBe('identifier: text "x" ≠ "y"');
	});

	it('passes a named leaf whose text is unchanged', () => {
		const a = node('call_expression', 'f(x)', [node('identifier', 'x')]);
		expect(astStructuralDiff(a, node('call_expression', 'f(x)', [node('identifier', 'x')]))).toBeNull();
	});

	it('fails the rust string whose content gained a space', async () => {
		using parser = await rustParser();
		using original = parser.parse('fn f() { let s = "foo\\x42\\x43bar"; }');
		using respelled = parser.parse('fn f() { let s = "foo\\x42\\x43 bar"; }');
		expect(astStructuralDiff(original.root, original.root)).toBeNull();
		expect(astStructuralDiff(original.root, respelled.root)).toMatch(/string_content: text "bar" ≠ " bar"/);
	}, 60_000);
});

describe('astStructuralDiff compares extras as one ordered sequence', () => {
	it('fails a comment whose text changed', async () => {
		using parser = await rustParser();
		using a = parser.parse('fn f() { /* x */ 1 }');
		using b = parser.parse('fn f() { /* y */ 1 }');
		expect(astStructuralDiff(a.root, b.root)).toBe('extras[0]: block_comment "/* x */" ≠ block_comment "/* y */"');
	}, 60_000);

	it('fails a dropped comment and an added one', async () => {
		using parser = await rustParser();
		using withComment = parser.parse('fn f() { /* x */ 1 }');
		using without = parser.parse('fn f() { 1 }');
		expect(astStructuralDiff(withComment.root, without.root)).toBe('extras[0]: block_comment "/* x */" ≠ none');
		expect(astStructuralDiff(without.root, withComment.root)).toBe('extras[0]: none ≠ block_comment "/* x */"');
	}, 60_000);

	it('fails a doc marker respelled as a plain comment', async () => {
		using parser = await rustParser();
		using doc = parser.parse('/*! x */\nfn f() {}');
		using plain = parser.parse('/* x */\nfn f() {}');
		expect(astStructuralDiff(doc.root, plain.root)).toMatch(/^extras\[0\]:/);
	}, 60_000);

	it('passes a comment seated under another parent with the same bytes', async () => {
		using parser = await rustParser();
		using inside = parser.parse('fn f() { (/* c */ 1) }');
		using before = parser.parse('fn f() { /* c */ (1) }');
		const parentOf = (root: TSNode) => root.descendantsOfType('block_comment')[0]!.parent!.type;
		expect(parentOf(inside.root)).toBe('parenthesized_expression');
		expect(parentOf(before.root)).toBe('block');
		expect(astStructuralDiff(inside.root, before.root)).toBeNull();
	}, 60_000);
});
