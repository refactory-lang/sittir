import { describe, expect, it } from 'vitest';
import { treeParser, upstreamLanguageOf, type ParserLanguage, type TSNode } from '../validate/common.ts';
import { ourLanguageOf } from './upstream-parse.ts';

const inSwitch = (label: string): string => `class C { void m() { switch (x) { case ${label}: break; } } }\n`;

type Patterns = readonly (readonly [string, string])[];

const SHARED: readonly (readonly [string, Patterns])[] = [
	['1', [['constant_pattern', '1']]],
	['A.B', [['constant_pattern', 'A.B']]],
	['a', [['constant_pattern', 'a']]],
	['null', [['constant_pattern', 'null']]]
];

const CORRECTED: readonly (readonly [string, Patterns, Patterns])[] = [
	[
		'(a, b)',
		[
			['recursive_pattern', '(a, b)'],
			['constant_pattern', 'a'],
			['constant_pattern', 'b']
		],
		[['constant_pattern', '(a, b)']]
	],
	[
		'(a)',
		[['constant_pattern', '(a)']],
		[
			['parenthesized_pattern', '(a)'],
			['constant_pattern', 'a']
		]
	],
	['new C()', [['constant_pattern', 'new C()']], []],
	['a = b', [['constant_pattern', 'a = b']], []],
	['a is int', [['constant_pattern', 'a is int']], []],
	['await a', [['constant_pattern', 'await a']], []],
	['a?.b', [['constant_pattern', 'a?.b']], []],
	['a ? b : c', [['constant_pattern', 'a ? b : c']], []]
];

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

describe('csharp reads a case label as Roslyn does: every label is a pattern, and an expression in it is one constant', () => {
	it.each(SHARED)('reads case %j: with the patterns %j, as upstream does', async (label, patterns) => {
		expect(await labelPatterns(await upstreamLanguageOf('csharp'), label)).toEqual(patterns);
		expect(await labelPatterns(await ourLanguageOf('csharp'), label)).toEqual(patterns);
	});

	it.each(CORRECTED)('reads case %j: with the patterns %j where upstream reads %j', async (label, ours, upstream) => {
		expect(await labelPatterns(await ourLanguageOf('csharp'), label)).toEqual(ours);
		expect(await labelPatterns(await upstreamLanguageOf('csharp'), label)).toEqual(upstream);
	});
});
