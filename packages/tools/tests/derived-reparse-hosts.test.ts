import { afterAll, describe, expect, it } from 'vitest';
import { applyHost } from '@sittir/common';
import { findReparsedNodeAtOffset, hostlessReason, loadRenderReparseContext, type RenderReparseContext } from '../src/validate/read-render-parse.ts';
import { loadLanguageForGrammar, loadNativeRender, treeParser, wrapForReparse, disposeNativeEngines } from '../src/validate/common.ts';

afterAll(disposeNativeEngines);

async function contextFor(grammar: 'python' | 'regex' | 'rust' | 'typescript'): Promise<RenderReparseContext & Disposable> {
	using owned = new DisposableStack();
	const parser = owned.use(treeParser(await loadLanguageForGrammar(grammar)));
	const ctx = await loadRenderReparseContext(grammar, parser, await loadNativeRender(grammar));
	const held = owned.move();
	return { ...ctx, [Symbol.dispose]: () => held.dispose() };
}

const hostFor = (grammar: string, kind: string, ctx: Awaited<ReturnType<typeof contextFor>>) =>
	wrapForReparse('x', kind, grammar, ctx.kindToSupertypes, { adoptedVariantKinds: ctx.adoptedVariantKinds, root: ctx.root });

describe('a kind with no declared host is hosted through a parent that is', () => {
	it('python: statements reach the declared statement hosts, a match block a derived one', async () => {
		using ctx = await contextFor('python');
		for (const kind of ['return_statement', 'match_statement', 'match_block', 'block', 'suite_block']) {
			expect(hostFor('python', kind, ctx), kind).not.toBeNull();
		}
	}, 120_000);

	it('regex: a kind whose corpus holds zero-width instances is still hosted through its parent', async () => {
		using ctx = await contextFor('regex');
		for (const kind of ['term_group', 'character_class', 'count_quantifier']) {
			expect(hostFor('regex', kind, ctx), kind).not.toBeNull();
		}
	}, 120_000);

	it('typescript: a kind only a parent contains has a host', async () => {
		using ctx = await contextFor('typescript');
		expect(hostFor('typescript', 'object_type_content', ctx)).not.toBeNull();
	}, 120_000);

	it('members of a supertype the parser inlines keep their host', async () => {
		using python = await contextFor('python');
		for (const kind of ['assert_statement', 'print_statement', 'import_statement', 'suite_inline']) {
			expect(hostFor('python', kind, python), kind).not.toBeNull();
		}
		using rust = await contextFor('rust');
		for (const kind of ['associated_type', 'function_signature_item']) {
			expect(hostFor('rust', kind, rust), kind).not.toBeNull();
		}
	}, 120_000);

	it('typescript: an alias display kind keeps its supertype host', async () => {
		using ctx = await contextFor('typescript');
		expect(ctx.kindToSupertypes.get('this_type')).toContain('primary_type');
		expect(hostFor('typescript', 'this_type', ctx)).not.toBeNull();
	}, 120_000);

	it('a kind with no node of its own is excluded as hidden, not as hostless', async () => {
		using ctx = await contextFor('python');
		expect(hostlessReason('_simple_statements', '_simple_statements', ctx)).toBe('hidden-kind');
		expect(hostFor('python', '_simple_statements', ctx)).toBeNull();
		expect(hostlessReason('return_statement', 'return_statement', ctx)).toBe('no-reparse-wrapper');
	}, 120_000);
});

async function expectStorageHosts(grammar: 'python' | 'rust' | 'typescript', display: string, cases: readonly (readonly [string, string])[]) {
	using ctx = await contextFor(grammar);
	const ids = new Set<number>();
	for (const [source, kind] of cases) {
		using tree = ctx.parser.parse(source);
		const original = tree.root.descendantsOfType(display)[0]!;
		ids.add(original.grammarId);
		const hosted = wrapForReparse(original.text, kind, grammar, ctx.kindToSupertypes, {
			root: ctx.root,
			targetKind: original.type,
			adoptedVariantKinds: ctx.adoptedVariantKinds
		});
		expect(hosted).not.toBeNull();
		using reparsed = ctx.parser.parse(hosted!.text);
		expect(reparsed.root.hasError).toBe(false);
		const found = findReparsedNodeAtOffset(reparsed.root, original.grammarId, hosted!);
		expect(found, `${kind} (${original.grammarId}/${original.typeId}): ${hosted!.text}`).not.toBeNull();
		expect(found!.toString()).toBe(original.toString());
	}
	expect(ids.size).toBe(cases.length);
}

describe('the reparsed node is found by grammar id', () => {
	it('python: derives separate hosts for physical lambda kinds sharing one display alias', async () => {
		await expectStorageHosts('python', 'lambda_expression', [
			['_ = lambda: x', 'lambda'],
			['[x for x in lambda: x]', 'lambda_within_for_in_clause']
		]);
	}, 120_000);

	it('rust: a value path and a type path sharing the qualified identifier display each reparse where they parse', async () => {
		await expectStorageHosts('rust', 'qualified_identifier', [
			['fn f() { a::b(); }', 'scoped_identifier'],
			['fn f() -> a::B {}', 'scoped_type_identifier']
		]);
	}, 120_000);

	it("typescript: a value name, a type name and an import alias's entity name sharing the qualified identifier display each reparse where they parse", async () => {
		await expectStorageHosts('typescript', 'qualified_identifier', [
			['@a.b\nclass C {}', 'nested_identifier'],
			['import x = a.b;', '_import_alias_nested_identifier'],
			['let x: a.B;', 'nested_type_identifier']
		]);
	}, 120_000);

	it("python: a case clause's tuple pattern and an assignment's target list sharing the bare tuple pattern display each reparse where they parse", async () => {
		await expectStorageHosts('python', 'bare_tuple_pattern', [
			['match x:\n    case a, b:\n        pass\n', 'case_pattern_list'],
			['a, b = c', 'pattern_list']
		]);
	}, 120_000);

	it('python: the named yield and the yield keyword it wraps are told apart', async () => {
		using parser = treeParser(await loadLanguageForGrammar('python'));
		using tree = parser.parse('yield\n');
		const named = tree.root.descendantsOfType('yield').find((n) => n.isNamed)!;
		const keyword = named.child(0)!;
		expect(keyword.isNamed).toBe(false);
		const hosted = { text: 'yield\n', offset: 0 };
		expect(findReparsedNodeAtOffset(tree.root, named.grammarId, hosted)?.isNamed).toBe(true);
		expect(findReparsedNodeAtOffset(tree.root, keyword.grammarId, hosted)?.isNamed).toBe(false);
	}, 120_000);

	it('python: a node that starts at the line break before the hole is found', async () => {
		using parser = treeParser(await loadLanguageForGrammar('python'));
		const text = 'match x:\n    case 1:\n        pass\n';
		using tree = parser.parse(text);
		const block = tree.root.descendantsOfType('match_block')[0]!;
		const offset = text.indexOf('case');
		expect(block.startIndex).toBeLessThan(offset);
		expect(findReparsedNodeAtOffset(tree.root, block.grammarId, { text, offset })).not.toBeNull();
		expect(findReparsedNodeAtOffset(tree.root, 'match_block', { text, offset })?.type).toBe('match_block');
	}, 120_000);

	it('python: a multi-line string keeps its inside when the render is indented into a block', async () => {
		using parser = treeParser(await loadLanguageForGrammar('python'));
		const rendered = 'x = 1\nreturn f"""\n{y}\n  tail"""';
		const parse = (text: string) => parser.parse(text);
		expect(applyHost('def f():\n    $r', rendered).text).toBe('def f():\n    x = 1\n    return f"""\n    {y}\n      tail"""');
		expect(applyHost('def f():\n    $r', rendered, parse).text).toBe('def f():\n    x = 1\n    return f"""\n{y}\n  tail"""');
	}, 120_000);
});
