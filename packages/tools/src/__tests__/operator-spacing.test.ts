import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { languageByName } from '../languages.ts';
import { treeParser, type TSNode } from '../validate/common.ts';
import { FRAMES, NAMES, operatorsOf, sampleOf, touch } from './operator-grouping.ts';
import { ourLanguageOf } from './upstream-parse.ts';

const STORAGES = ['object', 'arena'] as const;

const SPACED: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
	csharp: { binaryExpression: ['operator'], assignmentExpression: ['operator'], conditionalExpression: ['qmark', 'colon'] },
	go: { binaryExpression: ['operator'] },
	java: { binaryExpression: ['operator'], assignmentExpression: ['operator'], ternaryExpression: ['qmark', 'colon'] },
	python: { binaryOperator: ['operator'] },
	rust: { binaryExpression: ['operator'], assignmentExpression: ['eq'], compoundAssignmentExpr: ['operator'] },
	typescript: { binaryExpressionDefault: ['operator'], assignmentExpression: ['eq'], augmentedAssignmentExpression: ['operator'], ternaryExpression: ['qmark', 'colon'] }
};

type Builders = Readonly<Record<string, ((slots: object) => unknown) & Readonly<Record<string, (slots: object) => unknown>>>>;

const CSHARP_FORMS: Readonly<Record<string, string>> = { '&': 'reference', '--': 'update', '++': 'update' };

const UNARY: Readonly<Record<string, readonly [builder: string, operand: string, operators: readonly string[]]>> = {
	csharp: ['prefixUnaryExpression', 'argument', ['-', '+', '!', '~', '&', '^', '--', '++']],
	go: ['unaryExpression', 'argument', ['-', '+', '!', '^', '*', '&', '<-']],
	java: ['unaryExpression', 'argument', ['-', '+', '!', '~']],
	python: ['unaryOperator', 'argument', ['-', '+', '~']],
	rust: ['unaryExpression', 'argument', ['-', '!', '*']],
	typescript: ['unaryExpression', 'argument', ['-', '+', '!', '~']]
};

const REFUSED_BY_THE_COMPILER: Readonly<Record<string, readonly string[]>> = {
	typescript: ['a < T > > b', 'a < T > >= b', 'a < T > >> b', 'a < T > >>> b']
};

type Slot = (...value: readonly unknown[]) => unknown;
type Parsed = Readonly<Record<string, Slot | number | undefined>> & { readonly $with: Readonly<Record<string, Slot>> };

const tokensOf = (node: TSNode): string => (node.childCount === 0 ? node.text : `(${node.type} ${node.children.map((child) => tokensOf(child!)).join(' ')})`);

const isParsed = (node: unknown): node is Parsed => typeof node === 'object' && node !== null && '$with' in node;

describe.each(Object.keys(FRAMES))('%s: an operator right beside another', async (grammar) => {
	const { expression, before, after } = FRAMES[grammar]!;
	const { all } = operatorsOf(grammar, expression, NAMES);
	const parser = treeParser(await ourLanguageOf(grammar));
	const language = await languageByName(grammar);
	const { Tight } = language.kinds as unknown as { readonly Tight: number };
	const render = Object.fromEntries(
		Object.entries(SPACED[grammar]!).map(([kind, tokens]) => [kind, Object.fromEntries(tokens.map((token) => [token, { before: Tight, after: Tight }]))])
	);
	const layouts: readonly (readonly [string, object])[] = [
		["with the grammar's own spaces", {}],
		['with no space around an operator', { render }]
	];
	const readingOf = (text: string): string | undefined => {
		using tree = parser.parse(before + text + after);
		return tree.root.hasError ? undefined : tokensOf(tree.root);
	};
	const refused = REFUSED_BY_THE_COMPILER[grammar] ?? [];
	const texts = [...new Set(all.flatMap((left) => all.filter((right) => touch(left, right)).map((right) => sampleOf([left, right]).text)))].filter((text) => !refused.includes(text) && readingOf(text) !== undefined);

	describe.each(layouts)('%s', (_, options) => {
		it.each(STORAGES)('is read as before once a slot is set to what it holds, in %s storage', async (nodeStorage) => {
			using engine = await createEngine(language, { nodeStorage, ...options });
			const readings = new Map<string, string | undefined>();
			const otherwise = new Set<string>();
			for (const text of texts) {
				const root = engine.parse(before + text + after) as unknown as { $query(): { readonly $descendants: Iterable<unknown> } };
				for (const node of root.$query().$descendants) {
					if (!isParsed(node)) continue;
					const own = String(node);
					if (!readings.has(own)) readings.set(own, readingOf(own));
					if (readings.get(own) === undefined) continue;
					for (const slot of Object.keys(node.$with)) {
						const read = node[slot];
						const held = typeof read === 'function' ? read.call(node) : undefined;
						if (held === undefined) continue;
						const made = String(node.$with[slot]!(...(Array.isArray(held) ? held : [held])));
						if (made !== own && readingOf(made) !== readings.get(own)) otherwise.add(`${slot} of ${own} -> ${made}`);
					}
				}
			}
			expect(texts.length).toBeGreaterThan(100);
			expect([...otherwise]).toEqual([]);
		});

		it.each(STORAGES)('is read as the two written apart when one is built around the other, in %s storage', async (nodeStorage) => {
			using engine = await createEngine(language, { nodeStorage, ...options });
			const [builder, operand, operators] = UNARY[grammar]!;
			const unary = (engine.build as unknown as Builders)[builder]!;
			const formOf = (operator: string): string | undefined => (grammar === 'csharp' ? (CSHARP_FORMS[operator] ?? 'operator') : undefined);
			const build = (operator: string, value: unknown): unknown => {
				const form = formOf(operator);
				return (form === undefined ? unary : unary[form]!)({ ...(form === 'reference' ? {} : { operator }), [operand]: value });
			};
			const otherwise = operators.flatMap((outer) =>
				operators.flatMap((inner) => {
					const made = String(build(outer, build(inner, 'a')));
					return readingOf(made) === readingOf(`${outer} ${inner} a`) ? [] : [`${outer} ${inner} a -> ${made}`];
				})
			);
			expect(otherwise).toEqual([]);
		});
	});
});
