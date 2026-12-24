import { GENERATED_HEADER_TEXT } from '../../util/generated-source.ts';
import type { NodeTestBlock, NodeTestCase, NodeTestMatcher, NodeTestStatement, NodeTestsEmitInput } from '../inputs/tests.ts';
import { arrowValue, callValue, dottedValue, memberValue, nameValue, objectValue, stringValue } from '../value-expression.ts';
import type { ValueExpression } from '../inputs/value-expression.ts';
import { codeKit, pinnedGapsOf, type B, type Expression } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import type { EmitBuilt } from './index.ts';
import { valueNodeOf } from './value-expression.ts';

const UNTESTED = 'Untested: no builder call builds the child each needs';

const refusedText = {
	read: (text: string): Expression => {
		throw new Error(`a node test states every value as data, not as the text '${text}'`);
	}
};

export function emitNodeTests(builders: B, input: NodeTestsEmitInput, pin: string, kinds: PinnedKinds): EmitBuilt {
	const t = pinnedGapsOf(builders, pin);
	const { id, str, values, constant } = codeKit(t, kinds);
	const value = (expression: ValueExpression): Expression => valueNodeOf(t, kinds, expression, refusedText);
	const statement = (expression: ValueExpression) => t.expressionStatement(value(expression));
	const note = (text: string) => t.comment.line(` ${text}`);
	const source = (name: string) => nameValue(name);
	const of = (name: string, ...args: ValueExpression[]) => callValue(source(name), ...args);

	const matched = (actual: ValueExpression, matcher: NodeTestMatcher): ValueExpression => {
		const expected = of('expect', actual);
		switch (matcher.kind) {
			case 'toBe':
				return callValue(memberValue(expected, 'toBe'), matcher.value);
			case 'toBeDefined':
				return callValue(memberValue(expected, 'toBeDefined'));
			case 'toBeGreaterThanZero':
				return callValue(memberValue(expected, 'toBeGreaterThan'), { kind: 'numberValue', value: 0 });
			case 'toContain':
				return callValue(memberValue(expected, 'toContain'), stringValue(matcher.text));
			case 'notToThrow':
				return callValue(memberValue(memberValue(expected, 'not'), 'toThrow'));
		}
	};
	const stated = (each: NodeTestStatement) => {
		switch (each.kind) {
			case 'boundValue':
				return constant(each.name, value(each.value));
			case 'expectation':
				return statement(matched(each.actual, each.matcher));
			case 'builtNodeCheck':
				return statement(of('expectBuiltNode', source(each.node)));
		}
	};
	const thunk = (statements: ReturnType<typeof stated>[]) => t.arrowFunction.callSignature({ parameters: t.formalParameters(), body: t.statementBlock(...statements) });
	const titled = (callee: ValueExpression, title: string, body: Expression) =>
		t.expressionStatement(t.callExpressionCall({ callee: value(callee) as never, arguments: t.arguments(str(title), body) }));
	const skippable = (name: string, knownFailure: string | undefined) => (knownFailure === undefined ? source(name) : dottedValue(name, 'skip'));
	const reason = (knownFailure: string | undefined) => (knownFailure === undefined ? [] : `known-failing: ${knownFailure}`.split('\n').map(note));
	const reasoned = <S extends ReturnType<typeof titled>>(node: S, knownFailure: string | undefined) =>
		knownFailure === undefined ? node : node.$trivia.leading(...reason(knownFailure));
	const testCase = (each: NodeTestCase) =>
		reasoned(titled(skippable('it', each.knownFailure), each.title, thunk(each.statements.map(stated))), each.knownFailure);
	const described = (block: NodeTestBlock, index: number) => {
		const node = titled(skippable('describe', block.knownFailure), block.title, thunk(block.cases.map(testCase)));
		const leading = [...(index === 0 ? [] : ['\n\n']), ...reason(block.knownFailure)];
		return leading.length === 0 ? node : node.$trivia.leading(...leading);
	};

	const awaited = (expression: ValueExpression) => t.awaitExpression(value(expression) as never);
	const engine = (options?: ValueExpression) =>
		awaited(of('sharedEngine', arrowValue([], of('createEngine', source('language'), ...(options === undefined ? [] : [options])))));
	const engines = constant(
		'engines',
		t.object(t.pair({ key: 'record', value: engine() }), t.pair({ key: 'object', value: engine(objectValue([{ key: 'nodeStorage', value: stringValue('object') }], false)) }))
	);

	const node = source('node');
	const expectation = (actual: ValueExpression, expected: ValueExpression) => statement(matched(actual, { kind: 'toBe', value: expected }));
	const isNodeOf = (argument: ValueExpression) => of('isNode', argument);
	const expectBuiltNode = t.functionDeclaration({
		name: 'expectBuiltNode',
		parameters: t.formalParameters(t.formalParametersElements(t.requiredParameter({ name: 'node', type: t.typeAnnotation(kinds.ObjectKeyword) }))),
		returnType: t.typeAnnotation(kinds.VoidKeyword),
		body: t.statementBlock(
			expectation(of('sourceOf', node), dottedValue('Source', 'Factory')),
			t.expressionStatement(
				t.callExpressionCall({
					callee: t.memberExpression({ object: t.callExpressionCall({ callee: 'expect', arguments: t.arguments(t.binaryExpression.in({ left: str('$source'), right: id('node') })) }), operator: '.', property: 'toBe' }),
					arguments: t.arguments(t.false)
				})
			),
			expectation(isNodeOf(node), { kind: 'booleanValue', value: true }),
			expectation(isNodeOf(callValue(dottedValue('Object', 'fromEntries'), callValue(dottedValue('Object', 'entries'), node))), { kind: 'booleanValue', value: false })
		)
	});

	const construction = t.arrowFunction.callSignature({
		parameters: t.formalParameters(
			t.formalParametersElements(t.requiredParameter({ name: '_' }), t.requiredParameter({ name: t.lhsExpression(t.objectPattern(t.pairPattern({ key: 'build', value: 'ir' }))) }))
		),
		body: t.statementBlock(...input.blocks.map(described))
	});
	const each = callValue(dottedValue('describe', 'each'), callValue(dottedValue('Object', 'entries'), source('engines')));
	const suite = titled(each, '%s construction', construction);
	const imports = [
		values('vitest', 'describe', 'it', 'expect'),
		values('@sittir/common', 'createEngine'),
		values('@sittir/common/testing', 'sharedEngine'),
		values('@sittir/common/utils', 'isNode', 'Source', 'sourceOf'),
		t.importStatement.clauseFrom({ importClause: t.importClause.defaultImport({ identifier: 'language' }), source: str('../src/index.ts') })
	];
	const root = t.program({
		statements: [
			imports[0]!.$trivia.leading(note(GENERATED_HEADER_TEXT)),
			...imports.slice(1),
			engines.$trivia.leading('\n\n'),
			constant('TSKindId', value(memberValue(memberValue(source('engines'), 'record'), 'kinds'))),
			expectBuiltNode.$trivia.leading('\n\n'),
			input.untested.length === 0 ? suite.$trivia.leading('\n\n') : suite.$trivia.leading('\n\n', note(UNTESTED), ...input.untested.map((entry) => note(`  ${entry}`)), '\n\n')
		]
	});
	return { root, diagnostics: [] };
}
