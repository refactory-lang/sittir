import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { languageByName } from '../languages.ts';
import { treeParser, type TSNode } from '../validate/common.ts';
import { FRAMES } from './operator-grouping.ts';
import { ourLanguageOf } from './upstream-parse.ts';

const STORAGES = ['object', 'arena'] as const;

const APART: Readonly<Record<string, readonly string[]>> = {
	go: ['1 .a', '0 .a', '07 .a', '1 .(T)', '-1 .a'],
	java: ['0 .a', '1 .f', '10 .f', '07 .a', '1 .f()'],
	python: ['1 .real', '0 .real', '00 .real', '1_0 .real', '-1 .real', '1 .real.imag'],
	rust: [
		'1. .. 2.',
		'1. ..',
		'1. ..= 2.',
		'1. .max(2.)',
		'-1. .. 2.',
		'a + 1. .. 2.',
		'match x { -1. ..= 2. => 1, _ => 2 }',
		'match x { 1. .. => 1, _ => 2 }'
	],
	typescript: ['1 .toFixed()', '0 .a', '1_000 .a', '1 .a.b', '-1 .a']
};

const TOUCHING: Readonly<Record<string, readonly string[]>> = {
	csharp: ['1.ToString()', '0x1.ToString()', '1.0.ToString()', '1..2', '0..n', 'a1.b'],
	go: ['1..a', '1.5.a', '1i.a', 'a1.b', 'a[1].b', 'a1.(T)'],
	java: ['1.0.a', '1..a', '1L.a', '1f.a', 'a1.b', 'a[1].b', 'a1.b()'],
	python: ['1..real', '1.0.real', '0x1.real', '1j.real', '1e5.real', 'a1.b', 'a_.b', 'a[1].b'],
	rust: ['0..n', '0..=n', '1.0..2.0', 'a1..b1', '1f32..n', 'x.0.1', 'a1.b', '1.max(2)'],
	typescript: ['1..a', '1.0.a', '1.5.a', '0x1.a', '0b1.a', '0o7.a', '1n.a', '1e5.a', '.5.a', 'a1.b', 'a[1].b']
};

type Builders = any;

const BUILT: Readonly<Record<string, (build: Builders) => readonly (readonly [made: unknown, written: string])[]>> = {
	csharp: (build) => [
		[build.memberAccessExpression({ object: build.integerLiteral('1'), operator: '.', property: 'b' }), '1.b'],
		[
			build.returnStatement(build.memberAccessExpression({ object: 'a1', operator: '.', property: 'b' })),
			'return a1.b;'
		]
	],
	go: (build) => [
		[build.selectorExpression({ object: build.intLiteral('1'), property: 'b' }), '1 .b'],
		[build.returnStatement(build.selectorExpression({ object: 'a1', property: 'b' })), 'return a1.b']
	],
	java: (build) => [
		[build.fieldAccess({ object: build.decimalIntegerLiteral('1'), property: 'b' }), '1 .b'],
		[build.returnStatement(build.fieldAccess({ object: 'a1', property: 'b' })), 'return a1.b;']
	],
	python: (build) => [
		[build.attribute({ object: build.integer('1'), property: 'real' }), '1 .real'],
		[build.attribute({ object: 'a1', property: 'real' }), 'a1.real']
	],
	rust: (build) => [
		[
			build.rangeExpression.bounded({
				start: build.binaryExpression({ left: 'a', operator: '+', right: build.floatLiteral('1.') }),
				operator: '..',
				end: build.floatLiteral('2.')
			}),
			'a + 1. ..2.'
		],
		[
			build.rangePattern.bounded({
				start: build.negativeLiteral(build.floatLiteral('1.')),
				operator: '..=',
				end: build.floatLiteral('2.')
			}),
			'-1. ..=2.'
		],
		[build.returnExpression(build.fieldExpression({ object: 'a1', property: 'b' })), 'return a1.b']
	],
	typescript: (build) => [
		[build.memberExpression({ object: build.number('1'), property: 'a' }), '1 .a'],
		[build.returnStatement(build.memberExpression({ object: 'a1', property: 'b' })), 'return a1.b;'],
		[
			build.assignmentExpression({ left: 'x', right: build.memberExpression({ object: 'a1', property: 'b' }) }),
			'x = a1.b'
		]
	]
};

type Slot = (...value: readonly unknown[]) => unknown;
type Parsed = Readonly<Record<string, Slot | number | undefined>> & { readonly $with: Readonly<Record<string, Slot>> };

const tokensOf = (node: TSNode): string =>
	node.childCount === 0 ? node.text : `(${node.type} ${node.children.map((child) => tokensOf(child!)).join(' ')})`;

const isParsed = (node: unknown): node is Parsed => typeof node === 'object' && node !== null && '$with' in node;

describe.each(Object.keys(TOUCHING))('%s: a number right before a dot', async (grammar) => {
	const { before, after } = FRAMES[grammar]!;
	const parser = treeParser(await ourLanguageOf(grammar));
	const language = await languageByName(grammar);
	const readingOf = (text: string): string | undefined => {
		using tree = parser.parse(before + text + after);
		return tree.root.hasError ? undefined : tokensOf(tree.root);
	};

	describe.each(STORAGES)('in %s storage', (nodeStorage) => {
		const setToWhatItHolds = async (
			text: string,
			visit: (own: string, made: string, slot: string) => void
		): Promise<void> => {
			using engine = await createEngine(language, { nodeStorage });
			const root = engine.parse(before + text + after) as unknown as {
				$query(): { readonly $descendants: Iterable<unknown> };
			};
			const dot = text.lastIndexOf('.');
			const beside = text.slice(dot - 1, dot + 1);
			let reached = false;
			for (const node of root.$query().$descendants) {
				if (!isParsed(node)) continue;
				const own = String(node);
				if (!text.includes(own)) continue;
				reached ||= own.includes(beside) && Object.keys(node.$with).length > 0;
				for (const slot of Object.keys(node.$with)) {
					const read = node[slot];
					const held = typeof read === 'function' ? read.call(node) : undefined;
					if (held !== undefined) visit(own, String(node.$with[slot]!(...(Array.isArray(held) ? held : [held]))), slot);
				}
			}
			expect(reached, `${text}: a node that holds its last dot`).toBe(true);
		};

		it.each(APART[grammar] ?? [])('%s is read as before once a slot is set to what it holds', async (text) => {
			expect(readingOf(text), text).toBeDefined();
			const otherwise = new Set<string>();
			await setToWhatItHolds(text, (own, made, slot) => {
				if (readingOf(text.replace(own, () => made)) !== readingOf(text)) otherwise.add(`${slot} of ${own} -> ${made}`);
			});
			expect([...otherwise]).toEqual([]);
		});

		it.each(TOUCHING[grammar]!)('%s gains no space', async (text) => {
			expect(readingOf(text), text).toBeDefined();
			const otherwise = new Set<string>();
			await setToWhatItHolds(text, (own, made, slot) => {
				if (made !== own) otherwise.add(`${slot} of ${own} -> ${made}`);
			});
			expect([...otherwise]).toEqual([]);
		});

		it('a built number keeps the space it needs, and a name that ends in a digit takes none', async () => {
			using engine = await createEngine(language, { nodeStorage });
			for (const [made, written] of BUILT[grammar]!(engine.build)) expect(String(made)).toBe(written);
		});
	});
});

const PUT: readonly (readonly [grammar: string, text: string, slot: string, number: (build: Builders) => unknown, written: string])[] = [
	['go', 'a.b', 'object', (build) => build.intLiteral('1'), '1 .b'],
	['java', 'a.b', 'object', (build) => build.decimalIntegerLiteral('1'), '1 .b'],
	['python', 'a.b', 'object', (build) => build.integer('1'), '1 .b'],
	['rust', 'a..b', 'start', (build) => build.floatLiteral('1.'), '1. ..b'],
	['typescript', 'a.b', 'object', (build) => build.number('1'), '1 .b']
];

describe.each(PUT)('%s: a number put into %s by an edit', async (grammar, text, slot, number, written) => {
	const { before, after } = FRAMES[grammar]!;
	const language = await languageByName(grammar);

	it.each(STORAGES)('keeps apart from the dot after it, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(language, { nodeStorage });
		const root = engine.parse(before + text + after) as unknown as { $query(): { readonly $descendants: Iterable<unknown> } };
		const node = [...root.$query().$descendants].filter(isParsed).find((node) => String(node) === text && slot in node.$with)!;
		expect(String(node.$with[slot]!(number(engine.build)))).toBe(written);
		(node as unknown as { $update(edit: (draft: Record<string, unknown>) => void): void }).$update((draft) => {
			draft[slot] = number(engine.build);
		});
		expect(String(root)).toBe(before + written + after);
	});
});

describe('rust: a name right before a quote, in a token tree written with no space', async () => {
	const language = await languageByName('rust');
	const { Tight } = language.kinds as unknown as { readonly Tight: number };

	it.each(STORAGES)('keeps the space where the two would be one literal, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(language, {
			nodeStorage,
			render: { delimTokenTreeParen: { tokens: { separator: Tight } } }
		});
		const { build } = engine as unknown as { readonly build: Builders };
		const written = (text: string): readonly [built: string, edited: string] => {
			const root = engine.parse(`fn f() { m!${text}; }`) as unknown as {
				$query(): { readonly $descendants: Iterable<unknown> };
			};
			const tree = [...root.$query().$descendants].filter(isParsed).find((node) => String(node) === text)!;
			const tokens = (tree.tokens as () => readonly unknown[])();
			return [String(build.delimTokenTreeParen(...tokens)), String(tree.$with.tokens!(...tokens))];
		};
		expect(['(b "x")', "(b 'x')", '(c "x")', '(b . c)'].map(written)).toEqual([
			['(b "x")', '(b "x")'],
			["(b 'x')", "(b 'x')"],
			['(c "x")', '(c "x")'],
			['(b.c)', '(b . c)']
		]);
	});
});
