import type { ValueExpression } from '../inputs/value-expression.ts';
import { needsAssertedParentheses, needsReceiverParentheses } from '../value-expression.ts';
import { codeKit, type B, type Expression } from './code.ts';
import type { PinnedKinds } from './engine.ts';
import { predefinedTypeOf } from './type-expression.ts';

export interface VerbatimValues {
	readonly read: (text: string) => Expression;
}

export function valueNodeOf(t: B, kinds: PinnedKinds, value: ValueExpression, verbatim: VerbatimValues): Expression {
	const { id, dot, call, str, num, key, objectOf, paren, lambda, block, switched, ret } = codeKit(t, kinds);
	const again = (inner: ValueExpression): Expression => valueNodeOf(t, kinds, inner, verbatim);
	const grouped = (inner: ValueExpression, needs: (value: ValueExpression) => boolean) => (needs(inner) ? t.parenthesizedExpression.sequence(again(inner)) : again(inner));
	const receiver = (inner: ValueExpression) => grouped(inner, needsReceiverParentheses);
	switch (value.kind) {
		case 'nameValue':
			return id(value.name);
		case 'memberValue':
			return value.optional === true
				? t.memberExpression({ object: receiver(value.object) as never, operator: '?.', property: value.property })
				: dot(receiver(value.object) as Parameters<typeof dot>[0], value.property);
		case 'callValue':
			return value.optional === true
				? t.callExpression.member({ callee: receiver(value.callee) as never, arguments: t.arguments(...(value.arguments.map(again) as never[])) })
				: call(receiver(value.callee) as Parameters<typeof call>[0], ...value.arguments.map(again));
		case 'assertedValue':
			return t.asExpression({ expression: grouped(value.expression, needsAssertedParentheses) as never, type: predefinedTypeOf(t, kinds, value.type) });
		case 'nonNullValue':
			return t.nonNullExpression(receiver(value.expression) as never);
		case 'nullishValue':
			return t.binaryExpression({ left: again(value.left) as never, operator: '??', right: again(value.right) as never });
		case 'spreadValue':
			return t.spreadElement(again(value.expression) as never) as unknown as Expression;
		case 'newValue':
			return t.newExpression({ callee: receiver(value.callee) as never, arguments: t.arguments(...(value.arguments.map(again) as never[])) });
		case 'arrayValue':
			return t.array(...(value.elements.map(again) as never[]));
		case 'arrowValue': {
			const [first, ...others] = value.parameters.map((parameter) => t.requiredParameter({ name: parameter.name, ...(parameter.type === undefined ? {} : { type: t.typeAnnotation(predefinedTypeOf(t, kinds, parameter.type)) }) }));
			const parameters = first === undefined ? t.formalParameters() : t.formalParameters(t.formalParametersElements(first, ...others));
			return t.arrowFunction.callSignature({ parameters, body: again(value.body) });
		}
		case 'kindTestValue':
			return lambda(['kind'], block(switched('kind', [[value.kinds, ret(t.true)]], again, t.false)), 'number');
		case 'sequenceValue': {
			const [first, second, ...rest] = value.expressions.map(again);
			return second === undefined ? paren(first!) : t.parenthesizedExpression.sequence(t.sequenceExpression(first!, second, ...rest));
		}
		case 'assignmentValue':
			return t.assignmentExpression({ left: again(value.target) as never, right: again(value.value) as never });
		case 'subscriptValue':
			return t.subscriptExpression({ object: receiver(value.object) as never, index: again(value.index) as never });
		case 'nullValue':
			return t.null;
		case 'booleanValue':
			return value.value ? t.true : t.false;
		case 'stringValue':
			return str(value.value);
		case 'numberValue':
			return num(value.value);
		case 'verbatimValue':
			return verbatim.read(value.text);
		case 'objectValue': {
			const keyOf = (member: Exclude<(typeof value.members)[number], { readonly spread: unknown }>) =>
				'computed' in member ? t.computedPropertyName(again(member.computed)) : /^\d+$/.test(member.key) ? num(Number(member.key)) : key(member.key);
			const object = objectOf(value.members.map((member) => ('spread' in member ? t.spreadElement(again(member.spread)) : t.pair({ key: keyOf(member), value: again(member.value) }))));
			return value.asConst ? t.asExpression({ expression: object, type: 'const' }) : object;
		}
	}
}
