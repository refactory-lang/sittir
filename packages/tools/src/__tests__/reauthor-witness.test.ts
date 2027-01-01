import { describe, expect, it } from 'vitest';
import { evaluateGrammar, invoke, type RawGrammar } from '../codegen-surface.ts';
import { errorNodesOf, loadLanguageForGrammar, treeParser, type ParserLanguage, type TSNode } from '../validate/common.ts';
import type { MisreadWitness, RuleCause } from '../../../codegen/src/dsl/primitives/rule-cause.ts';
import { ourLanguageOf } from './upstream-parse.ts';
import { upstreamLanguageOf } from '../validate/common.ts';

interface WitnessCase {
	readonly grammar: string;
	readonly rule: string;
	readonly text: string;
	readonly kind: string;
	readonly symbols: readonly string[];
	readonly cause: RuleCause;
	readonly read?: string;
	readonly nodeText?: string;
}

const cases: WitnessCase[] = [];
const evaluated = new Map<string, RawGrammar>();
for (const grammar of await invoke('grammars', 'allGrammars')) {
	const raw = await evaluateGrammar(grammar);
	evaluated.set(grammar, raw);
	const { ruleCauses = {}, reservedCauses = {} } = raw;
	const declared = [...Object.entries(ruleCauses), ...Object.entries(reservedCauses).map(([set, declaration]) => [`reserved:${set}`, declaration] as const)];
	for (const [rule, declaration] of declared) {
		if (declaration.kind !== 'reauthored') continue;
		for (const { cause, witnesses = [] } of declaration.causes)
			for (const witness of witnesses) {
				const { text, kind, form } = witness;
				const { read, nodeText } = witness as Partial<MisreadWitness>;
				const symbols = form.map((item) => (typeof item === 'string' ? item : item.symbol));
				cases.push({ grammar, rule, text, kind, symbols, cause, ...(read === undefined ? {} : { read }), ...(nodeText === undefined ? {} : { nodeText }) });
			}
	}
}

const SENTINELS: Readonly<Record<string, readonly [string, string]>> = {
	typescript: ['let semmetreeBefore = 0;\n', 'let semmetreeAfter = 0;\n'],
	python: ['semmetree_before = 0\n', 'semmetree_after = 0\n'],
	rust: ['fn semmetree_before() {}\n', 'fn semmetree_after() {}\n'],
	go: ['func semmetreeBefore() {}\n', 'func semmetreeAfter() {}\n'],
	java: ['class SemmetreeBefore {}\n', 'class SemmetreeAfter {}\n'],
	csharp: ['class SemmetreeBefore {}\n', 'class SemmetreeAfter {}\n']
};

function nodesOf(root: TSNode): TSNode[] {
	const nodes: TSNode[] = [];
	const pending = [root];
	for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
		nodes.push(node);
		pending.push(...node.children.filter((child): child is TSNode => child !== null).reverse());
	}
	return nodes;
}

function subtypesOf({ language }: ParserLanguage, supertype: string): ReadonlySet<string> {
	const found = new Set<string>();
	const id = language.idForNodeType(supertype, true);
	if (id === null || !language.supertypes.includes(id)) return found;
	const pending = [id];
	for (let next = pending.pop(); next !== undefined; next = pending.pop())
		for (const sub of language.subtypes(next)) {
			const name = language.nodeTypeForId(sub);
			if (name === null || found.has(name)) continue;
			found.add(name);
			if (language.supertypes.includes(sub)) pending.push(sub);
		}
	return found;
}

async function upstreamParse(grammar: string, text: string, symbols: readonly string[]): Promise<{ kinds: Set<string>; hasError: boolean; holds: (kind: string) => boolean }> {
	const upstream = await upstreamLanguageOf(grammar);
	using parser = treeParser(upstream);
	using tree = parser.parse(text);
	const kinds = new Set(nodesOf(tree.root).map((node) => node.type));
	const holds = (kind: string): boolean => kinds.has(kind) || symbols.some((symbol) => kinds.has(symbol) && subtypesOf(upstream, kind).has(symbol));
	return { kinds, hasError: tree.root.hasError, holds };
}

type Reading = { readonly hasError: boolean; readonly first?: { readonly is: 'kind' | 'read'; readonly start: number; readonly end: number } };

function readingOf(language: ParserLanguage, text: string, isKind: (type: string) => boolean, read: string): Reading {
	using parser = treeParser(language);
	using tree = parser.parse(text);
	const first = nodesOf(tree.root).find(({ type }) => isKind(type) || type === read);
	return { hasError: tree.root.hasError, ...(first === undefined ? {} : { first: { is: isKind(first.type) ? 'kind' : 'read', start: first.startIndex, end: first.endIndex } }) };
}

async function shownNamesOf(grammar: string, kind: string): Promise<ReadonlySet<string>> {
	const raw = evaluated.get(grammar) ?? (await evaluateGrammar(grammar));
	const names = new Set([kind]);
	const pending: unknown[] = Object.values(raw.rules);
	for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
		if (Array.isArray(next)) pending.push(...next);
		else if (next !== null && typeof next === 'object') {
			const rule = next as { readonly type?: unknown; readonly named?: unknown; readonly value?: unknown; readonly content?: { readonly type?: unknown; readonly name?: unknown } };
			if (rule.type === 'ALIAS' && rule.named === true && rule.content?.type === 'SYMBOL' && rule.content.name === kind && typeof rule.value === 'string') names.add(rule.value);
			pending.push(...Object.values(next));
		}
	}
	return names;
}

const MISREAD_HOLDS = { hasError: false, branchHasError: false, upstream: 'read', branch: 'kind', overlap: true } as const;

async function misreadFacts(grammar: string, text: string, kind: string, read: string, symbols: readonly string[]) {
	const [upstreamParser, branchParser] = [await upstreamLanguageOf(grammar), await loadLanguageForGrammar(grammar)];
	const shown = await shownNamesOf(grammar, kind);
	const upstreamSubtypes = subtypesOf(upstreamParser, kind);
	const branchSubtypes = new Set([...shown].flatMap((name) => [...subtypesOf(branchParser, name)]));
	const upstream = readingOf(upstreamParser, text, (type) => type === kind || (symbols.includes(type) && upstreamSubtypes.has(type)), read);
	const { hasError: branchHasError, first: branch } = readingOf(branchParser, text, (type) => shown.has(type) || branchSubtypes.has(type), read);
	const overlap = upstream.first !== undefined && branch !== undefined && upstream.first.start < branch.end && branch.start < upstream.first.end;
	return { hasError: upstream.hasError, branchHasError, upstream: upstream.first?.is, branch: branch?.is, overlap };
}

const REGROUPED_HOLDS = { hasError: false, branchHasError: false, upstream: false, branch: true } as const;

async function regroupedFacts(grammar: string, text: string, kind: string, nodeText: string) {
	const shown = await shownNamesOf(grammar, kind);
	const holdsIn = (language: ParserLanguage, names: ReadonlySet<string>): { readonly hasError: boolean; readonly holds: boolean } => {
		using parser = treeParser(language);
		using tree = parser.parse(text);
		return { hasError: tree.root.hasError, holds: nodesOf(tree.root).some((node) => names.has(node.type) && text.slice(node.startIndex, node.endIndex) === nodeText) };
	};
	const [upstreamParser, branchParser] = [await upstreamLanguageOf(grammar), await loadLanguageForGrammar(grammar)];
	const upstream = holdsIn(upstreamParser, new Set([kind, ...subtypesOf(upstreamParser, kind)]));
	const branch = holdsIn(branchParser, new Set([...shown, ...[...shown].flatMap((name) => [...subtypesOf(branchParser, name)])]));
	return { hasError: upstream.hasError, branchHasError: branch.hasError, upstream: upstream.holds, branch: branch.holds };
}

const REJECTION_HOLDS = { semmetreeClean: true, claimed: true, onClaimed: true } as const;

async function rejectionFacts(grammar: string, text: string, kind: string) {
	const ours = await ourLanguageOf(grammar);
	using upstreamParser = treeParser(await upstreamLanguageOf(grammar));
	using upstreamTree = upstreamParser.parse(text);
	using ourParser = treeParser(ours);
	using ourTree = ourParser.parse(text);
	const shown = await shownNamesOf(grammar, kind);
	const subtypes = new Set([...shown].flatMap((name) => [...subtypesOf(ours, name)]));
	const claimed = nodesOf(ourTree.root).filter(({ type }) => shown.has(type) || subtypes.has(type));
	const errors = errorNodesOf(upstreamTree.root);
	const end = (node: TSNode): number => Math.max(node.endIndex, node.startIndex + 1);
	const onClaimed = claimed.some((node) => errors.some((error) => error.startIndex < end(node) && node.startIndex < end(error)));
	return { semmetreeClean: !ourTree.root.hasError, claimed: claimed.length > 0, onClaimed };
}

async function semmetreeRejection(grammar: string, text: string): Promise<{ hasError: boolean; confined: boolean }> {
	const sentinels = SENTINELS[grammar];
	if (sentinels === undefined) throw new Error(`no sentinel statements for ${grammar}: add a valid statement pair to SENTINELS`);
	const language = await loadLanguageForGrammar(grammar);
	if (!language.isOverride) throw new Error(`${grammar} has no .smtree/parser.wasm to judge its authored rules`);
	const [before, after] = sentinels;
	const witness = text.endsWith('\n') ? text : `${text}\n`;
	using parser = treeParser(language);
	using tree = parser.parse(before + witness + after);
	const [start, end] = [before.length, before.length + witness.length];
	const root = tree.root;
	const statements = root.childCount === 1 && root.child(0)!.childCount > 0 ? root.child(0)! : root;
	const first = statements.child(0);
	const last = statements.children.findLast((child) => child?.isNamed === true && child.childCount > 0) ?? null;
	const confined =
		!root.isError &&
		first !== null &&
		!first.hasError &&
		first.endIndex <= start &&
		last !== null &&
		!last.hasError &&
		last.startIndex >= end &&
		nodesOf(root)
			.filter((node) => node.isError || node.isMissing)
			.every((node) => node.startIndex >= start && node.endIndex <= end);
	return { hasError: root.hasError, confined };
}

describe('reauthoring grammar witnesses', () => {
	it('is declared by at least one grammar, so the cases below check something', () => {
		expect(cases.map(({ grammar, rule }) => `${grammar}:${rule}`)).toContain('python:tuple');
	});

	it('fails a misread witness whose text upstream already reads as the witness kind', async () => {
		expect(await misreadFacts('rust', 'fn f() { return |x| x; }\n', 'closure_expression', 'binary_expression', [])).not.toEqual(MISREAD_HOLDS);
	});

	it('reads a witness kind as the grammar\'s own parser shows it, under each name an alias gives it', async () => {
		expect(await misreadFacts('typescript', '@a.b class C {}\n', 'nested_identifier', 'member_expression', [])).toEqual(MISREAD_HOLDS);
	});

	it('fails a misread witness whose kind the grammar\'s own parser doesn\'t read at that span', async () => {
		expect(await misreadFacts('typescript', 'let x = a.b;\n', 'nested_identifier', 'member_expression', [])).not.toEqual(MISREAD_HOLDS);
	});

	it('fails a misread witness the grammar\'s own parser reads with an error', async () => {
		expect(await misreadFacts('python', 'x: tuple[int, *tuple[str, ...]]\ntype a.b = int\n', 'splat_type', 'subscript', [])).not.toEqual(MISREAD_HOLDS);
	});

	it("fails a rejected-syntax witness whose upstream error lies outside the claimed kind", async () => {
		expect(await rejectionFacts('typescript', "const x = 1;\nexport type * from './x.ts';\n", 'lexical_declaration')).not.toEqual(REJECTION_HOLDS);
	});

	it('fails a misread witness whose two first nodes are unrelated', async () => {
		expect(await misreadFacts('rust', 'fn f() { loop { break |x| x; } let y = -1; }\n', 'unary_expression', 'binary_expression', [])).not.toEqual(MISREAD_HOLDS);
	});

	it("holds a misread witness that names a node's text where only the grammar's own parser has that node", async () => {
		expect(await regroupedFacts('python', 'x: A[int] | B[int].C\n', 'member_type', 'B[int].C')).toEqual(REGROUPED_HOLDS);
	});

	it("fails one whose node both parsers have, and one whose node neither has", async () => {
		expect(await regroupedFacts('python', 'a & b\n', 'binary_operator', 'a & b')).toEqual({ ...REGROUPED_HOLDS, upstream: true });
		expect(await regroupedFacts('python', 'a & b | c\n', 'binary_operator', 'b | c')).toEqual({ ...REGROUPED_HOLDS, branch: false });
	});

	it.each(cases)('$grammar $rule: upstream accepts or rejects $text as its cause says ($kind)', async ({ grammar, rule, text, kind, symbols, cause, read, nodeText }) => {
		if (cause === 'misreads-valid-syntax') {
			if (nodeText !== undefined) {
				expect(await regroupedFacts(grammar, text, kind, nodeText)).toEqual(REGROUPED_HOLDS);
				return;
			}
			expect(await misreadFacts(grammar, text, kind, read!, symbols)).toEqual(MISREAD_HOLDS);
			return;
		}
		if (cause === 'rejects-valid-syntax') {
			const facts = await rejectionFacts(grammar, text, kind);
			expect(facts.claimed, `semmetree's tree holds no '${kind}': a hidden kind must be named by a visible one`).toBe(true);
			expect(facts).toEqual(REJECTION_HOLDS);
			return;
		}
		const { kinds, hasError, holds } = await upstreamParse(grammar, text, symbols);
		expect(hasError).toBe(false);
		expect(holds(kind)).toBe(true);
		if (cause === 'accepts-other-kind') expect(kinds.has(rule)).toBe(false);
		if (cause === 'accepts-invalid-syntax') expect(await semmetreeRejection(grammar, text)).toEqual({ hasError: true, confined: true });
	});
});
