import { describe, expect, it } from 'vitest';
import python from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const py = await createEngine(python, { nodeStorage: 'object' });
const pyStrict = await createEngine(python, { api: 'strict', nodeStorage: 'object' });

const two = () => py.build.integerDecimal.plain('2');
const negativeOne = () => pyStrict.build.simplePattern.negative(py.build.integerDecimal.plain('1'));

function firstCasePattern(pattern: string) {
	const statement = py.parse(`match x:\n    case ${pattern}:\n        pass\n`).statements()[0]!;
	if (!py.is.matchStatement(statement)) throw new Error('expected a match statement');
	const first = statement.body()[0]!.pattern();
	if (!py.is.casePattern(first)) throw new Error('expected one case pattern');
	return first;
}

describe('a slot that splices a hidden rule admits that rule\'s envelope and stores its content', () => {
	it('builds -1 | 2 and 2 | -1 from the seated negative form, and reads the negative back', () => {
		const negative = negativeOne();
		expect(negative.$type).toBe(py.kinds.SimplePattern);
		const first = pyStrict.build.unionPattern(negative, two());
		expect(first.$render()).toBe('-1 | 2');
		expect(py.is.simplePatternNegative(first.patterns()[0])).toBe(true);
		expect(String(first.patterns()[0])).toBe(String(negative.content()));
		const second = pyStrict.build.unionPattern(two(), negativeOne());
		expect(second.$render()).toBe('2 | -1');
		expect(py.is.simplePatternNegative(second.patterns()[1]!)).toBe(true);
	});

	it('places a parsed simple_pattern envelope into a built union and through a parsed union\'s setter', () => {
		const envelope = firstCasePattern('-1').content();
		if (!py.is.simplePattern(envelope)) throw new Error('expected a simple pattern');
		const built = pyStrict.build.unionPattern(envelope, two());
		expect(built.$render()).toBe('-1 | 2');
		expect(py.is.simplePatternNegative(built.patterns()[0])).toBe(true);
		const parsed = firstCasePattern('1 | 2').content();
		if (!py.is.simplePattern(parsed)) throw new Error('expected a simple pattern');
		const union = parsed.content();
		if (!py.is.unionPattern(union)) throw new Error('expected a union pattern');
		const edited = union.$with.patterns(envelope, two());
		expect(edited.$render()).toBe('-1 | 2');
		expect(py.is.simplePatternNegative(edited.patterns()[0])).toBe(true);
	});

	it('places a built or parsed simple_statements envelope into an inline suite, strict, loose and by config', () => {
		const statement = () => py.build.expressionStatement(py.build.identifier('a'));
		const built = py.build.simpleStatements(statement(), statement());
		const parsed = py.parse('a; b\n').statements()[0]!;
		if (!py.is.simpleStatements(parsed)) throw new Error('expected simple statements');
		for (const envelope of [built, parsed]) {
			for (const suite of [pyStrict.build.suiteInline(envelope), py.build.suiteInline(envelope), py.build.suiteInline({ statements: envelope })]) {
				expect(suite.statements()).toHaveLength(2);
			}
		}
		expect(py.build.ifStatement({ condition: py.build.identifier('x'), consequence: py.build.suiteInline(built) }).$render()).toBe('if x: a; a\n');
		expect(py.build.ifStatement({ condition: py.build.identifier('x'), consequence: py.build.suiteInline(parsed) }).$render()).toBe('if x: a; b\n');
	});

	it('admits the envelope at a mapping key and a keyword argument value, strict and loose', () => {
		const y = () =>
			pyStrict.build.casePattern(
				pyStrict.build.simplePattern(pyStrict.build.dottedName({ name: py.build.identifier('y') }))
			);
		for (const pair of [pyStrict.build.keyValuePattern({ key: negativeOne(), value: y() }), py.build.keyValuePattern({ key: negativeOne(), value: y() })]) {
			expect(pair.$render()).toBe('-1: y');
			expect(py.is.simplePatternNegative(pair.key())).toBe(true);
		}
		const k = () => py.build.identifier('k');
		for (const keyword of [pyStrict.build.keywordPattern({ member: k(), pattern: negativeOne() }), py.build.keywordPattern({ member: k(), pattern: negativeOne() })]) {
			expect(py.is.simplePatternNegative(keyword.pattern())).toBe(true);
		}
	});

	it('refuses an envelope that holds trivia of its own, naming the envelope', () => {
		const commented = negativeOne().$trivia.with({ leading: [py.build.comment('# c')] });
		expect(() => pyStrict.build.unionPattern(commented, two())).toThrow(
			/UnionPattern\.patterns: takes a simple_pattern's content, and this simple_pattern holds leading trivia of its own/
		);
	});
});
