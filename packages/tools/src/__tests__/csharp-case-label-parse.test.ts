import { describe, expect, it } from 'vitest';
import { treeParser, upstreamLanguageOf, type ParserLanguage, type TSNode } from '../validate/common.ts';
import { ourLanguageOf } from './upstream-parse.ts';

const inSwitch = (label: string): string => `class C { void m() { switch (x) { case ${label}: break; } } }\n`;

type Patterns = readonly (readonly [string, string])[];

const LABELS: readonly (readonly [string, Patterns])[] = [
	['1', [['constant_pattern', '1']]],
	['A.B', [['constant_pattern', 'A.B']]],
	['a', [['constant_pattern', 'a']]],
	['null', [['constant_pattern', 'null']]],
	['(a, b)', [['constant_pattern', '(a, b)']]],
	['(a)', [['parenthesized_pattern', '(a)'], ['constant_pattern', 'a']]],
	['new C()', []],
	['a = b', []],
	['a is int', []],
	['await a', []],
	['a?.b', []]
];

const MISREAD: readonly (readonly [string, Patterns, Patterns, string])[] = [['a ? b : c', [], [['declaration_pattern', 'a ? b']], '2026-12-19']];

async function patternKinds(): Promise<ReadonlySet<string>> {
	const { language } = await upstreamLanguageOf('csharp');
	const pattern = language.idForNodeType('pattern', true);
	if (pattern === null) throw new Error('upstream csharp declares no pattern supertype');
	return new Set(language.subtypes(pattern).map((id) => language.nodeTypeForId(id) ?? String(id)));
}

function patternsOf(node: TSNode, kinds: ReadonlySet<string>): [string, string][] {
	const own: [string, string][] = node.isNamed && kinds.has(node.type) ? [[node.type, node.text]] : [];
	return [...own, ...node.children.flatMap((child) => (child === null ? [] : patternsOf(child, kinds)))];
}

async function labelPatterns(language: ParserLanguage, label: string): Promise<[string, string][]> {
	using parser = treeParser(language);
	using tree = parser.parse(inSwitch(label));
	expect(tree.root.hasError).toBe(false);
	return patternsOf(tree.root, await patternKinds());
}

describe("csharp reads a case label as upstream does: a pattern wherever one parses, an expression only where no pattern does", () => {
	it.each(LABELS)('reads case %j: with the patterns %j', async (label, patterns) => {
		expect(await labelPatterns(await upstreamLanguageOf('csharp'), label)).toEqual(patterns);
		expect(await labelPatterns(await ourLanguageOf('csharp'), label)).toEqual(patterns);
	});

	it.each(MISREAD)('reads case %j: with the patterns %j where ours reads %j, as the user ruled to keep (%s)', async (label, upstream, ours, ruled) => {
		expect(ruled).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		expect(await labelPatterns(await upstreamLanguageOf('csharp'), label)).toEqual(upstream);
		expect(await labelPatterns(await ourLanguageOf('csharp'), label)).toEqual(ours);
	});
});
