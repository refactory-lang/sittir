import { describe, expect, it } from 'vitest';
import { allGrammars } from '@semmetree/codegen/grammars';
import { treeParser } from '../validate/common.ts';
import { ATOM, FRAMES, NAMES, operatorsOf, overriddenPrecedences, predict, rulesOf, sampleOf, touch, type Operator, type Operators } from './operator-grouping.ts';
import { namedNodes, namedSpans, ourLanguageOf } from './upstream-parse.ts';

type Difference = readonly [example: string, kinds: string, count: number];
type Listed = readonly [...Difference, reason: string];

const TYPE = 'the operand is a type, and a type takes everything that can continue it';
const PARENTHESIZED_NAME = 'a name in parentheses is an operand as well as a cast, so the sign after it joins two operands';
const RANGE_END = 'what follows the dots is the end of the range';
const POSTFIX_AFTER_DOTS = 'a `!` or a `--` after the dots starts the end of the range';
const UNARY_OPERAND = 'the operand is a unary expression, and an assignment is none';
const ASSIGNED_OPERATOR = 'it assigns to the result of an operator, which no program can';
const POSITIONS = 'a type with parentheses after `is` is a pattern with positions, and only a designation continues it';
const DESIGNATION = 'a type in parentheses with a name after it is a pattern that declares the name';
const NEW_ARGUMENTS = 'the type arguments and the parentheses belong to the `new`';
const CONSTRUCTED_NAME = '`await` or `yield` is the name of what `new` makes, and the angle brackets after it are comparisons';
const TYPE_ARGUMENTS_END = 'the token after the `>` can start an expression, so both signs are comparisons';
const DECREMENT_AFTER_TYPE = 'no `--` follows a type or a pattern, as in javac, so the parser takes it as two minus signs';
const DECREMENT_AFTER_VALUE = 'no `--` follows what a `switch` or a `with` gives, so the parser takes it as two minus signs';
const DECREMENTED_NAME = 'a name in parentheses is an operand as well as a cast, so the `--` after it is its own';

const PAIRS: Readonly<Record<string, readonly Listed[]>> = {
	csharp: [
		['a < b >>= c', 'binary_expression · assignment_expression', 2, 'the first `>` closes the type arguments of `a<b>`'],
		['a is [ T ] = b', 'is_expression · assignment_expression', 13, 'the brackets after `is` are a list pattern, so the assignment is to the test'],
		['a as T ? [ T ]', 'as_expression · conditional_access_expression_subscript', 1, TYPE],
		['a as T . T', 'as_expression · member_access_expression', 1, TYPE],
		['a as T [ T ]', 'as_expression · element_access_expression', 1, TYPE],
		['( T ) + a', 'cast_expression · prefix_unary_expression_operator', 3, PARENTHESIZED_NAME],
		['( T ) & a', 'cast_expression · prefix_unary_expression_reference', 1, PARENTHESIZED_NAME],
		['( T ) .. a', 'cast_expression · range_expression', 1, PARENTHESIZED_NAME],
		['( T ) * a', 'cast_expression · _pointer_indirection_expression', 1, PARENTHESIZED_NAME],
		['a .. [ T ] = b', 'range_expression · assignment_expression', 26, UNARY_OPERAND],
		['a .. [ T ]', 'range_expression · element_access_expression', 1, RANGE_END],
		['.. .. a', 'range_expression · range_expression', 1, 'a range takes no range as its end, so the second dots continue the first range'],
		['* [ T ] = a', '_pointer_indirection_expression · assignment_expression', 13, UNARY_OPERAND]
	],
	go: [['a [ T ] ( )', 'index_expression · call_expression_call', 1, 'a name in brackets before a call can be a type, so it is a type argument of the call']],
	java: [
		['a instanceof T . T', 'instanceof_expression · field_access', 1, TYPE],
		['( T ) + a', 'cast_expression · unary_expression', 4, PARENTHESIZED_NAME]
	],
	rust: [
		['a as T < b', 'type_cast_expression · binary_expression', 2, TYPE],
		['a as T <<= b', 'type_cast_expression · compound_assignment_expr', 1, TYPE],
		['a as T ( )', 'type_cast_expression · call_expression', 1, TYPE],
		['a as T :: T', 'type_cast_expression · scoped_identifier', 6, TYPE],
		['a as T ! ( )', 'type_cast_expression · macro_invocation', 1, TYPE],
		['a :: < > :: T', 'generic_function · scoped_identifier', 7, 'the type arguments belong to the path that goes on'],
		['a .. && b', 'range_expression_lower_bounded · binary_expression', 5, RANGE_END],
		['a .. <<= b', 'range_expression_lower_bounded · compound_assignment_expr', 1, 'no program can assign to a range, and rustc refuses the text too'],
		['a .. ( )', 'range_expression_lower_bounded · call_expression', 1, RANGE_END],
		['a .. :: T', 'range_expression_lower_bounded · scoped_identifier', 7, RANGE_END],
		['a .. ! ( )', 'range_expression_lower_bounded · macro_invocation', 1, RANGE_END],
		['a .. [ T ]', 'range_expression_lower_bounded · index_expression', 1, RANGE_END],
		['a .. ... b', 'range_expression_lower_bounded · range_expression_bounded', 1, RANGE_END],
		['a .. ..', 'range_expression_lower_bounded · range_expression_lower_bounded', 1, RANGE_END]
	],
	typescript: [
		['a as T < T >', 'as_expression · instantiation_expression', 1, TYPE],
		['a as T [ T ]', 'as_expression · subscript_expression', 2, TYPE],
		['a as T . T', 'as_expression · member_expression', 1, TYPE],
		['a as T & b', 'as_expression · binary_expression_default', 3, TYPE],
		['a satisfies T < T >', 'satisfies_expression · instantiation_expression', 1, TYPE],
		['a satisfies T [ T ]', 'satisfies_expression · subscript_expression', 1, TYPE],
		['a satisfies T . T', 'satisfies_expression · member_expression', 1, TYPE],
		['a satisfies T & b', 'satisfies_expression · binary_expression_default', 3, TYPE],
		['a < T > [ T ]', 'instantiation_expression · subscript_expression', 1, TYPE_ARGUMENTS_END],
		['a < T > ( )', 'instantiation_expression · call_expression_call', 1, 'the type arguments belong to the call'],
		['a < T > >> b', 'instantiation_expression · binary_expression_default', 7, TYPE_ARGUMENTS_END],
		['< T > ( ) => a', 'type_assertion · arrow_function', 1, 'the angle brackets hold the type parameters of the arrow function'],
		['new a < T >', 'new_expression · instantiation_expression', 1, NEW_ARGUMENTS],
		['new a < T > ( )', 'new_expression · call_expression_call', 2, NEW_ARGUMENTS]
	]
};

const RUNS: Readonly<Record<string, readonly Listed[]>> = {
	csharp: [
		['a && b << c ??= d', 'binary_expression · binary_expression · assignment_expression', 56, ASSIGNED_OPERATOR],
		['a is b << c ??= d', 'is_expression · binary_expression · assignment_expression', 3, ASSIGNED_OPERATOR],
		['a is b ( ) << c', 'is_expression · invocation_expression · binary_expression', 3, POSITIONS],
		['a is b ( ) ( )', 'is_expression · invocation_expression · invocation_expression', 1, POSITIONS],
		['a is b ( ) switch { }', 'is_expression · invocation_expression · switch_expression', 1, POSITIONS],
		['a is b ( ) with { }', 'is_expression · invocation_expression · with_expression', 1, POSITIONS],
		['a is b ( ) .. c', 'is_expression · invocation_expression · range_expression', 2, POSITIONS],
		['a is ( T ) -- b', 'is_expression · cast_expression · prefix_unary_expression_update', 1, DECREMENT_AFTER_TYPE],
		['a is ( T ) b switch { }', 'is_expression · cast_expression · switch_expression', 1, DESIGNATION],
		['a is ( T ) b with { }', 'is_expression · cast_expression · with_expression', 1, DESIGNATION],
		['a is ( T ) b .. c', 'is_expression · cast_expression · range_expression', 1, DESIGNATION],
		['a as T -- && b', 'as_expression · postfix_unary_expression_update · binary_expression', 4, DECREMENT_AFTER_TYPE],
		['a as T -- .. b', 'as_expression · postfix_unary_expression_update · range_expression', 2, DECREMENT_AFTER_TYPE],
		['a as T -- [ T ]', 'as_expression · postfix_unary_expression_update · element_access_expression', 1, DECREMENT_AFTER_TYPE],
		['( T ) -- [ T ] ??= a', 'cast_expression · prefix_unary_expression_update · assignment_expression', 1, DECREMENTED_NAME],
		['( T ) -- ^ a', 'cast_expression · prefix_unary_expression_update · prefix_unary_expression_operator', 1, DECREMENTED_NAME],
		['( T ) -- & a', 'cast_expression · prefix_unary_expression_update · prefix_unary_expression_reference', 1, DECREMENTED_NAME],
		['( T ) -- .. a', 'cast_expression · prefix_unary_expression_update · range_expression', 1, DECREMENTED_NAME],
		['( T ) -- * a', 'cast_expression · prefix_unary_expression_update · _pointer_indirection_expression', 1, DECREMENTED_NAME],
		['a switch { } -- && b', 'switch_expression · postfix_unary_expression_update · binary_expression', 4, DECREMENT_AFTER_VALUE],
		['a switch { } -- .. b', 'switch_expression · postfix_unary_expression_update · range_expression', 2, DECREMENT_AFTER_VALUE],
		['a switch { } -- [ T ]', 'switch_expression · postfix_unary_expression_update · element_access_expression', 1, DECREMENT_AFTER_VALUE],
		['a with { } -- && b', 'with_expression · postfix_unary_expression_update · binary_expression', 4, DECREMENT_AFTER_VALUE],
		['a with { } -- .. b', 'with_expression · postfix_unary_expression_update · range_expression', 2, DECREMENT_AFTER_VALUE],
		['a with { } -- [ T ]', 'with_expression · postfix_unary_expression_update · element_access_expression', 1, DECREMENT_AFTER_VALUE],
		['a .. -- && b', 'range_expression · postfix_unary_expression_update · binary_expression', 2, POSTFIX_AFTER_DOTS],
		['a .. -- ..', 'range_expression · postfix_unary_expression_update · range_expression', 1, POSTFIX_AFTER_DOTS],
		['a .. -- [ T ]', 'range_expression · postfix_unary_expression_update · element_access_expression', 1, POSTFIX_AFTER_DOTS],
		['a .. ! && b', 'range_expression · postfix_unary_expression_non_null · binary_expression', 4, POSTFIX_AFTER_DOTS],
		['a .. ! .. b', 'range_expression · postfix_unary_expression_non_null · range_expression', 2, POSTFIX_AFTER_DOTS],
		['a .. ! [ T ]', 'range_expression · postfix_unary_expression_non_null · element_access_expression', 1, POSTFIX_AFTER_DOTS]
	],
	java: [['a instanceof T ( ) -- - b', 'instanceof_expression · update_expression_postfix · binary_expression', 1, DECREMENT_AFTER_TYPE]],
	typescript: [
		['a < T > ! [ T ]', 'instantiation_expression · non_null_expression · subscript_expression', 1, TYPE_ARGUMENTS_END],
		['a < T > ! - b', 'instantiation_expression · non_null_expression · binary_expression_default', 1, TYPE_ARGUMENTS_END],
		['a < T > -- [ T ]', 'instantiation_expression · update_expression_postfix · subscript_expression', 1, TYPE_ARGUMENTS_END],
		['a < T > -- - b', 'instantiation_expression · update_expression_postfix · binary_expression_default', 1, TYPE_ARGUMENTS_END],
		['new a [ T ] < T >', 'new_expression · subscript_expression · instantiation_expression', 1, NEW_ARGUMENTS],
		['new a [ T ] < T > ( )', 'new_expression · subscript_expression · call_expression_call', 2, NEW_ARGUMENTS],
		['new a ?. T < T >', 'new_expression · member_expression · instantiation_expression', 1, NEW_ARGUMENTS],
		['new a ?. T < T > ( )', 'new_expression · member_expression · call_expression_call', 2, NEW_ARGUMENTS],
		['new a ?. ( ) < T >', 'new_expression · call_expression_member · instantiation_expression', 1, NEW_ARGUMENTS],
		['new a ?. ( ) < T > ( )', 'new_expression · call_expression_member · call_expression_call', 2, NEW_ARGUMENTS],
		['new a ! < T >', 'new_expression · non_null_expression · instantiation_expression', 1, NEW_ARGUMENTS],
		['new a ! < T > ( )', 'new_expression · non_null_expression · call_expression_call', 2, NEW_ARGUMENTS],
		['new await < T > a', 'new_expression · await_expression · type_assertion', 1, CONSTRUCTED_NAME],
		['new yield < T > a', 'new_expression · yield_expression · type_assertion', 1, CONSTRUCTED_NAME]
	]
};

const TAKES_ALL = 'its operand takes everything after it, which is what associating to the right gives an unordered pair';

const UNORDERED: Readonly<Record<string, readonly (readonly [operators: string, reason: string])[]>> = {
	rust: [
		['break_expression', TAKES_ALL],
		['assignment_expression', TAKES_ALL],
		['compound_assignment_expr', TAKES_ALL],
		['return_expression', TAKES_ALL],
		['yield_expression', TAKES_ALL]
	],
	typescript: [
		['assignment_expression', TAKES_ALL],
		['augmented_assignment_expression', TAKES_ALL],
		['yield_expression', TAKES_ALL],
		['new_expression', 'the parentheses after it are its own arguments'],
		['update_expression_prefix · update_expression_postfix', '`++a++` updates a value, which no program can']
	]
};

type Node = readonly [kind: string, text: string];

const CHAIN = 'upstream ends the conditional access after the first member. The meaning is the same, and `(a?.b).c` has its own parentheses node, so the tree still tells the two apart';
const NEVER_VALID = "no valid program has it with the compiler's grouping";

const READ_APART: Readonly<Record<string, readonly (readonly [text: string, ours: Node, compiler: string, reason: string])[]>> = {
	csharp: [
		['a?.b.c', ['member_access_expression', 'a?.b.c'], 'a?(.b.c)', CHAIN],
		['a?.b()', ['invocation_expression', 'a?.b()'], 'a?(.b())', CHAIN],
		['a?.b = c', ['assignment_expression', 'a?.b = c'], 'a?(.b = c)', CHAIN],
		['throw a ? b : c', ['conditional_expression', 'a ? b : c'], '(throw a) ? b : c', NEVER_VALID],
		['throw a ??= b', ['assignment_expression', 'a ??= b'], '(throw a) ??= b', NEVER_VALID],
		['a && [b] = c', ['assignment_expression', '[b] = c'], '(a && [b]) = c', NEVER_VALID],
		['a < b >>>= c', ['generic_name', 'a < b >'], '(a < b) >>>= c', NEVER_VALID],
		['a is (b) c switch { }', ['is_expression', 'a is (b) c'], 'a is ((b)c switch { })', NEVER_VALID],
		['a is int * b', ['is_expression', 'a is int'], 'a is (int * b)', NEVER_VALID],
		['a is b..c', ['range_expression', 'b..c'], '(a is b.)(.c)', NEVER_VALID]
	],
	java: [['a > b = c', ['assignment_expression', 'b = c'], '(a > b) = c', NEVER_VALID]],
	typescript: [
		['a ?? b || c', ['binary_expression_default', 'b || c'], '(a ?? b) || c', NEVER_VALID],
		['a<b>\nc', ['binary_expression_default', 'a<b'], 'a<b>; c', 'TypeScript ends the statement at the line break']
	]
};

const kindsOf = (operators: readonly Operator[]): string => operators.map(({ kind }) => kind).join(' · ');
const joins = (left: Operator, right: Operator): boolean => touch(left, right) || left.right !== undefined;

async function groupingOf(grammar: string) {
	const { expression, before, after } = FRAMES[grammar]!;
	const { all, compare }: Operators = operatorsOf(grammar, expression, NAMES);
	const parser = treeParser(await ourLanguageOf(grammar));
	const differing = new Set<string>();
	const unordered = new Set<string>();
	const isAsPredicted = (operators: readonly Operator[]): boolean => {
		const sample = sampleOf(operators);
		const prediction = predict(sample, compare, ATOM);
		using tree = parser.parse(before + sample.text + after);
		if ('refused' in prediction) return tree.root.hasError;
		if ('undecided' in prediction || tree.root.hasError) return false;
		for (const [first, second] of prediction.unordered) unordered.add(first.associativity === 'right' ? first.kind : kindsOf([first, second]));
		const spans = namedSpans(tree.root);
		return prediction.spans.every((span) => spans.has(span.split('-').map((at) => Number(at) + before.length).join('-')));
	};
	const differences = (runs: Iterable<readonly Operator[]>): Difference[] => {
		const read = new Set<string>();
		const unread = new Map<string, string>();
		for (const run of runs) {
			const { text } = sampleOf(run);
			if (isAsPredicted(run)) {
				read.add(text);
				continue;
			}
			differing.add(run.map(({ kind, label }) => `${kind} ${label}`).join(' | '));
			if (!unread.has(text)) unread.set(text, kindsOf(run));
		}
		const texts = new Map<string, string[]>();
		for (const [text, kinds] of unread) if (!read.has(text)) texts.set(kinds, [...(texts.get(kinds) ?? []), text]);
		return [...texts].map(([kinds, found]) => [found[0]!, kinds, found.length] as const);
	};
	function* pairs(): Generator<readonly Operator[]> {
		for (const first of all) for (const second of all) if (joins(first, second)) yield [first, second];
	}
	function* runsOfThree(): Generator<readonly Operator[]> {
		const alike = new Map(all.map((each) => [[each.kind, each.shift, each.reduce, each.associativity, each.left !== undefined, each.right !== undefined].join(' '), each]));
		const listed = (left: Operator, right: Operator): boolean => differing.has(`${left.kind} ${left.label} | ${right.kind} ${right.label}`);
		for (const first of alike.values())
			for (const second of alike.values()) {
				if (!joins(first, second) || listed(first, second)) continue;
				for (const third of alike.values()) if (joins(second, third) && !listed(second, third)) yield [first, second, third];
			}
	}
	return { all, pairs: differences(pairs()), runs: differences(runsOfThree()), unordered: [...unordered].sort() };
}

describe.each(Object.keys(FRAMES))('%s groups operators as the precedences of its grammar say', async (grammar) => {
	const grouping = await groupingOf(grammar);
	const withoutReason = (listed: readonly Listed[] = []): Difference[] => listed.map(([example, kinds, count]) => [example, kinds, count]);

	it('in every pair, but for the listed ones', () => {
		expect(grouping.pairs).toEqual(withoutReason(PAIRS[grammar]));
	});

	it('in every run of three that holds no listed pair, but for the listed ones', () => {
		expect(grouping.runs).toEqual(withoutReason(RUNS[grammar]));
	});

	it('and orders every pair, but for the listed ones', () => {
		expect(grouping.unordered).toEqual((UNORDERED[grammar] ?? []).map(([operators]) => operators).sort());
	});
});

describe('an expression a compiler reads otherwise, and why it stays', () => {
	it.each(Object.entries(READ_APART).flatMap(([grammar, rows]) => rows.map(([text, node, compiler]) => [grammar, text, node, compiler] as const)))('%s %j: ours holds %j, the compiler %j', async (grammar, text, [kind, held]) => {
		const { before, after } = FRAMES[grammar]!;
		using parser = treeParser(await ourLanguageOf(grammar));
		using tree = parser.parse(before + text + after);
		expect(tree.root.hasError).toBe(false);
		const start = before.length + text.indexOf(held);
		expect(namedNodes(tree.root).filter(({ span }) => span === `${start}-${start + held.length}`).map(({ type }) => type)).toContain(kind);
	});
});

describe.each(allGrammars())('%s', (grammar) => {
	it('writes no precedence directly inside another of a different value, since tree-sitter keeps only the outer one', () => {
		expect(overriddenPrecedences(grammar)).toEqual([]);
	});

	it('is checked for its operators, unless it has no expressions', () => {
		expect(grammar in FRAMES).toBe(['expression', '_expression'].some((rule) => rulesOf(grammar).has(rule)));
	});
});
