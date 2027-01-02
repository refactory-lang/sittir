import { describe, expect, it } from 'vitest';
import { loadCorpusEntries, loadDefaultWords, loadLanguageForGrammar, treeParser } from '../common.ts';
import { keepsTokens, runPortableRoundTrip, watchedTokens } from '../portable-round-trip.ts';

const CARRIED_CEILING = {
	csharp: 16,
	go: 0,
	java: 0,
	python: 6,
	rust: 0,
	typescript: 13
};

const CARRIED_PAIRS: Record<keyof typeof CARRIED_CEILING, readonly string[]> = {
	csharp: [
		'constructor_declaration unread',
		'function_pointer_type unread',
		'interpolated_string_expression_raw unread',
		'operator_declaration unread',
		'preproc_if_in_top_level unclaimed'
	],
	go: [],
	java: [],
	python: [
		'float_scientific scalar',
		'interpolation modifiers',
		'string readOnly'
	],
	rust: [],
	typescript: ['extends_clause_single unclaimed']
};

const PARSE_ERRORS: Record<keyof typeof CARRIED_CEILING, number> = {
	csharp: 1,
	go: 2,
	java: 32,
	python: 3,
	rust: 4,
	typescript: 11
};

describe('the portable round trip', () => {
	it('reads each entry of a bound grammar from its root, builds it back, and reparses its render to the same tree', async () => {
		const result = await runPortableRoundTrip('rust', [
			{ name: 'function', source: 'pub async fn f(a: u8) {}' },
			{ name: 'closure', source: 'fn g() { |a, mut b, _| a; }' }
		]);
		expect(result).toMatchObject({ total: 2, pass: 2, astMatchPass: 2, carried: [], errors: [], astMismatches: [] });
	});

	it('matches a tree that differs only by a separator or a quote: the two read as one structure and no other token changes', async () => {
		const result = await runPortableRoundTrip('python', [
			{ name: 'trailing comma', source: 'x = [1, 2,]\n' },
			{ name: 'quote', source: "x = f'a{b}'\n" },
			{ name: 'written semicolon', source: 'x = 1;\n' }
		]);
		expect(result).toMatchObject({ total: 3, pass: 3, astMatchPass: 3, errors: [], astMismatches: [] });
	});

	it('matches a tree that writes the default word of a slot for another word its grammar declares as the same', async () => {
		const result = await runPortableRoundTrip('typescript', [
			{ name: 'import attribute', source: "import a from 'b' assert { type: 'json' };\n" },
			{ name: 'constraint', source: 'type A<T: B> = T;\n' }
		]);
		expect(result).toMatchObject({ total: 2, pass: 2, astMatchPass: 2, spellingNormalized: 2, errors: [], astMismatches: [] });
	});

	it('counts a differing tree that loses a token or gains one, though the two read as one structure', async () => {
		const python = await runPortableRoundTrip('python', [{ name: 'comment', source: 'x = 1  # one\n' }]);
		expect(python).toMatchObject({ total: 1, pass: 1, astMatchPass: 0, astMismatches: [{ entry: 'comment', stage: 'ast' }] });
		const rust = await runPortableRoundTrip('rust', [{ name: 'crate visibility', source: 'crate mod foo;\n' }]);
		expect(rust).toMatchObject({ total: 1, pass: 1, astMatchPass: 0, astMismatches: [{ entry: 'crate visibility', stage: 'ast' }] });
	});

	it('counts a whitespace token the render changes: a leaf of the parse tree is a token whatever its text', async () => {
		const java = await runPortableRoundTrip('java', [{ name: 'spaces after a text block opens', source: 'class A {\n  String s = """   \nx""";\n}\n' }]);
		expect(java).toMatchObject({ total: 1, pass: 1, astMatchPass: 0, astMismatches: [{ entry: 'spaces after a text block opens' }] });
		const go = await runPortableRoundTrip('go', [{ name: 'statements on one line', source: 'package p\n\nfunc f() { a(); b() }\n' }]);
		expect(go).toMatchObject({ total: 1, pass: 1, astMatchPass: 0, astMismatches: [{ entry: 'statements on one line' }] });
	});

	it('builds a form with no content back through its nullary builder', async () => {
		const result = await runPortableRoundTrip('rust', [{ name: 'bare range', source: 'fn f() { ..; }' }]);
		expect(result).toMatchObject({ total: 1, pass: 1, astMatchPass: 1, carried: [], errors: [], astMismatches: [] });
	});

	it('counts an entry the read carries a node of whole, with the modifiers no arm at its path builds', async () => {
		const result = await runPortableRoundTrip('python', [{ name: 'debug', source: 'f"{x=}"\n' }]);
		expect(result).toMatchObject({
			total: 1,
			pass: 1,
			carried: [{ entry: 'debug', carries: [{ reason: 'modifiers', modifiers: ['debug'] }] }]
		});
	});

	it('counts a carry a parse error forces apart from the carried entries: it marks a fault of the input, not a gap of the bindings', async () => {
		const result = await runPortableRoundTrip('typescript', [{ name: 'signed literal type', source: 'let x: 2 | +4;' }]);
		expect(result).toMatchObject({
			total: 0,
			carried: [],
			erred: [{ entry: 'signed literal type', carries: [{ kind: 'or_type_expression', reason: 'error' }] }],
			armless: [],
			excluded: [{ entry: 'signed literal type', reason: 'parse-error' }],
			errors: []
		});
	});

	it('builds a macro call its statement terminates back in the expression statement the parser gives, and an item macro back bare', async () => {
		const names = ['Function declarations', 'Macro invocation - no arguments', 'Macro invocation - arbitrary tokens'];
		const entries = loadCorpusEntries('rust').filter(({ name }) => names.includes(name));
		expect(entries.map(({ name }) => name).sort()).toEqual([...names].sort());
		const result = await runPortableRoundTrip('rust', [...entries, { name: 'item macro', source: 'foo! { a }\nfn f() {\n    foo! { a }\n}\n' }]);
		expect(result).toMatchObject({ total: 4, pass: 4, astMatchPass: 4, errors: [], astMismatches: [] });
	});

	it('runs only for a grammar whose bindings give it a portable surface', async () => {
		expect(await runPortableRoundTrip('scm', [{ name: 'node', source: '(a)' }])).toBeUndefined();
	});
});

describe('the tokens a differing tree must keep', () => {
	const tokensOf = async (grammar: string, source: string): Promise<readonly string[]> => {
		using parser = treeParser(await loadLanguageForGrammar(grammar));
		using tree = parser.parse(source);
		return watchedTokens(tree.root).map(({ text }) => text);
	};

	it('are kept in order, so a comment that changes place counts', async () => {
		const before = await tokensOf('typescript', '// @ts-expect-error\nf(a);\n// other\ng(b);\n');
		const swapped = await tokensOf('typescript', '// other\nf(a);\n// @ts-expect-error\ng(b);\n');
		expect([...swapped].sort()).toEqual([...before].sort());
		expect(swapped).not.toEqual(before);
	});

	it('leave out the quotes of a delimiter pair, and keep a quote that opens no pair', async () => {
		expect(await tokensOf('python', "x = f'a'\n")).toEqual(await tokensOf('python', 'x = f"a"\n'));
		expect(await tokensOf('rust', "type X = T<'a>;\n")).toContain("'");
		expect(await tokensOf('rust', 'const S: &str = r#"a"#;\n')).toEqual(['const', 'S', ':', '&', 'str', '=', 'r#', 'a', '#']);
	});
});

describe.each(Object.entries(CARRIED_CEILING))('the portable round trip over the %s corpus', (grammar, ceiling) => {
	it(`carries ${ceiling} nodes whole, by a fixed set of kinds and reasons: a new carry or a new carried kind is a regression, and both only shrink as the bindings claim the kinds and modifiers carried; no node a path claims is carried as unclaimed`, async () => {
		const result = await runPortableRoundTrip(grammar);
		const pairs = [
			...new Set(
				(result?.carried ?? []).flatMap(({ carries }) => carries.map(({ kind, reason }) => `${kind} ${reason}`))
			)
		].sort();
		expect(pairs).toEqual(CARRIED_PAIRS[grammar as keyof typeof CARRIED_CEILING]);
		expect(result?.carried.flatMap(({ carries }) => carries).length).toBe(ceiling);
		expect(result?.armless).toEqual([]);
		expect(result?.excluded.map(({ reason }) => reason)).toEqual(Array(PARSE_ERRORS[grammar as keyof typeof CARRIED_CEILING]).fill('parse-error'));
	}, 300_000);
});

describe('a word the built code may write for another', () => {
	const keeps = async (grammar: string, source: string, built: string): Promise<boolean> => {
		const defaultWords = await loadDefaultWords(grammar);
		using parser = treeParser(await loadLanguageForGrammar(grammar));
		using from = parser.parse(source);
		using to = parser.parse(built);
		return keepsTokens(watchedTokens(from.root, defaultWords), watchedTokens(to.root));
	};
	const importing = (word: string): string => `import a from 'b' ${word} { type: 'json' };\n`;

	it('is the default of the slot the source fills with another of its words', async () => {
		expect(await keeps('typescript', importing('assert'), importing('with'))).toBe(true);
		expect(await keeps('typescript', importing('assert'), importing('assert'))).toBe(true);
	});

	it('is never the other word: the default the source writes stays', async () => {
		expect(await keeps('typescript', importing('with'), importing('assert'))).toBe(false);
	});

	it('is no word the grammar leaves without a default, though one slot takes both', async () => {
		expect((await loadDefaultWords('typescript')).lexical_declaration).toBeUndefined();
		expect(await keeps('typescript', 'let a = 1;\n', 'const a = 1;\n')).toBe(false);
		expect(await keeps('typescript', 'const a = 1;\n', 'let a = 1;\n')).toBe(false);
	});

	it('is the other word only in its own slot: a key spelled like it stays', async () => {
		expect(await keeps('typescript', "import a from 'b' with { assert: 'json' };\n", "import a from 'b' with { with: 'json' };\n")).toBe(false);
	});
});
