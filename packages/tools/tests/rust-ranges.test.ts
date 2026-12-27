import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	inFunction,
	rangeStatement,
	readingKey,
	type RangeContext,
	type RangeReadings
} from '../src/census/rust-ranges.ts';
import { loadLanguageForGrammar, treeParser } from '../src/validate/common.ts';

const RUSTC = JSON.parse(
	readFileSync(new URL('./__fixtures__/rust-ranges.json', import.meta.url), 'utf8')
) as RangeReadings;
const RANGE_KINDS = [
	'range_expression_bounded',
	'range_expression_lower_bounded',
	'range_expression_upper_bounded',
	'range_expression_unbounded'
];
const BEFORE_A_BLOCK: ReadonlySet<RangeContext> = new Set(['for', 'while', 'if', 'match', 'if ==', 'if &&', 'if let']);

const parser = treeParser(await loadLanguageForGrammar('rust'));

const readingOf = (statement: string): string => {
	using tree = parser.parse(inFunction(statement));
	return tree.root.hasError
		? 'refused'
		: readingKey(tree.root.descendantsOfType(RANGE_KINDS).map((node) => node!.text));
};

// `break {}` takes the block as its value, also where rustc ends the operand before a block.
const takesTheBlock = (range: string, context: RangeContext): boolean =>
	range.endsWith('break') && BEFORE_A_BLOCK.has(context);

// rustc reads an attribute on a range's end, and `..` as the parameters of a trait written as a function.
const REFUSED = [
	'for i in break {}',
	'while break {}',
	'for i in ..#[x] n {}',
	'a[..#[x] n];',
	'fn h(x: [u8; 2]) -> impl Fn(..) {}'
];

describe(`the ranges of a statement are those ${RUSTC.rustc} reads (\`npx tsx packages/tools/src/scripts/record-rust-ranges.ts\` records them)`, () => {
	const rows = Object.entries(RUSTC.ranges).flatMap(([range, readings]) =>
		Object.entries(readings).flatMap(([reading, contexts]) =>
			contexts.map((context) => ({ range, context, reading, statement: rangeStatement(range, context) }))
		)
	);

	it('for every form of a range in every place', () => {
		expect(rows.length).toBeGreaterThan(4000);
		expect(
			rows
				.filter(({ range, context }) => !takesTheBlock(range, context))
				.flatMap(({ statement, reading }) =>
					readingOf(statement) === reading ? [] : [[statement, readingOf(statement), reading]]
				)
		).toEqual([]);
	});

	it('but for a `break` before a block', () => {
		expect(
			rows.filter(({ range, context }) => takesTheBlock(range, context)).map(({ statement }) => readingOf(statement))
		).toEqual(rows.filter(({ range, context }) => takesTheBlock(range, context)).map(() => 'refused'));
	});

	it('for the statements given one by one', () => {
		const known = new Set(REFUSED);
		expect(
			Object.entries(RUSTC.statements).flatMap(([statement, ranges]) =>
				known.has(statement) || readingOf(statement) === readingKey(ranges)
					? []
					: [[statement, readingOf(statement), ranges]]
			)
		).toEqual([]);
		expect(REFUSED.map(readingOf)).toEqual(REFUSED.map(() => 'refused'));
	});
});
