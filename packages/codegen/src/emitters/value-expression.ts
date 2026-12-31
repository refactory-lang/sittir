import { asciiJson } from '../util/generated-source.ts';
import type { ArrowParameter, ObjectValueMember, ValueExpression } from './inputs/value-expression.ts';

export type { ValueExpression } from './inputs/value-expression.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import { wordsOf } from './type-expression.ts';
import { quoteKey } from '../util/identifier-shape.ts';

export const nameValue = (name: string): ValueExpression => ({ kind: 'nameValue', name });

export const memberValue = (object: ValueExpression, property: string): ValueExpression => ({ kind: 'memberValue', object, property });

export const dottedValue = (namespace: string, name: string): ValueExpression => memberValue(nameValue(namespace), name);

export const callValue = (callee: ValueExpression, ...args: ValueExpression[]): ValueExpression => ({ kind: 'callValue', callee, arguments: args });

export const assertedValue = (expression: ValueExpression, type: 'any' | 'never'): ValueExpression => ({ kind: 'assertedValue', expression, type });

export const nonNullValue = (expression: ValueExpression): ValueExpression => ({ kind: 'nonNullValue', expression });

export const nullishValue = (left: ValueExpression, right: ValueExpression): ValueExpression => ({ kind: 'nullishValue', left, right });

export const spreadValue = (expression: ValueExpression): ValueExpression => ({ kind: 'spreadValue', expression });

export const newValue = (callee: ValueExpression, ...args: ValueExpression[]): ValueExpression => ({ kind: 'newValue', callee, arguments: args });

export const arrowValue = (parameters: readonly ArrowParameter[], body: ValueExpression): ValueExpression => ({ kind: 'arrowValue', parameters, body });

export const kindTestValue = (kinds: readonly ValueExpression[]): ValueExpression => ({ kind: 'kindTestValue', kinds });

export const sequenceValue = (expressions: readonly ValueExpression[]): ValueExpression => ({ kind: 'sequenceValue', expressions });

export const assignmentValue = (target: ValueExpression, value: ValueExpression): ValueExpression => ({ kind: 'assignmentValue', target, value });

export const memberValuesOf = (member: ObjectValueMember): readonly ValueExpression[] => ('spread' in member ? [member.spread] : 'computed' in member ? [member.computed, member.value] : [member.value]);

export const subscriptValue = (object: ValueExpression, index: ValueExpression): ValueExpression => ({ kind: 'subscriptValue', object, index });

export const nullValue: ValueExpression = { kind: 'nullValue' };

export const booleanValue = (value: boolean): ValueExpression => ({ kind: 'booleanValue', value });

export const arrayValue = (elements: readonly ValueExpression[]): ValueExpression => ({ kind: 'arrayValue', elements });

export const stringValue = (value: string): ValueExpression => ({ kind: 'stringValue', value });

export const numberValue = (value: number): ValueExpression => {
	if (!Number.isInteger(value) || value < 0) throw new Error(`a number value is a non-negative integer, not ${value}`);
	return { kind: 'numberValue', value };
};

export const verbatimValue = (text: string): ValueExpression => ({ kind: 'verbatimValue', text });

export const objectValue = (members: readonly ObjectValueMember[], asConst: boolean): ValueExpression => ({ kind: 'objectValue', members, asConst });

export const valueOfKindType = (type: TypeExpression): ValueExpression => {
	if (type.kind === 'qualifiedIdentifier') return dottedValue(type.qualifier, type.name);
	if (type.kind === 'literalType' && typeof type.value === 'string') return stringValue(type.value);
	if (type.kind === 'literalType' && typeof type.value === 'number') return numberValue(type.value);
	throw new Error(`a kind discriminant is a member, a string or a number, not a ${type.kind}`);
};

export const printObjectKey = (key: string): string => (/^\d+$/.test(key) ? key : quoteKey(key));

export function verbatimValueTexts(value: ValueExpression): string[] {
	switch (value.kind) {
		case 'verbatimValue':
			return [value.text];
		case 'assertedValue':
		case 'nonNullValue':
		case 'spreadValue':
			return verbatimValueTexts(value.expression);
		case 'nullishValue':
			return [...verbatimValueTexts(value.left), ...verbatimValueTexts(value.right)];
		case 'memberValue':
			return verbatimValueTexts(value.object);
		case 'callValue':
		case 'newValue':
			return [...verbatimValueTexts(value.callee), ...value.arguments.flatMap(verbatimValueTexts)];
		case 'arrayValue':
			return value.elements.flatMap(verbatimValueTexts);
		case 'kindTestValue':
			return value.kinds.flatMap(verbatimValueTexts);
		case 'sequenceValue':
			return value.expressions.flatMap(verbatimValueTexts);
		case 'arrowValue':
			return verbatimValueTexts(value.body);
		case 'assignmentValue':
			return [...verbatimValueTexts(value.target), ...verbatimValueTexts(value.value)];
		case 'subscriptValue':
			return [...verbatimValueTexts(value.object), ...verbatimValueTexts(value.index)];
		case 'objectValue':
			return value.members.flatMap(memberValuesOf).flatMap(verbatimValueTexts);
		case 'nameValue':
		case 'stringValue':
		case 'numberValue':
		case 'nullValue':
		case 'booleanValue':
			return [];
	}
}

export function referencedValueNames(value: ValueExpression): string[] {
	switch (value.kind) {
		case 'nameValue':
			return [value.name];
		case 'assertedValue':
		case 'nonNullValue':
		case 'spreadValue':
			return referencedValueNames(value.expression);
		case 'nullishValue':
			return [...referencedValueNames(value.left), ...referencedValueNames(value.right)];
		case 'memberValue':
			return referencedValueNames(value.object);
		case 'callValue':
		case 'newValue':
			return [...referencedValueNames(value.callee), ...value.arguments.flatMap(referencedValueNames)];
		case 'arrayValue':
			return value.elements.flatMap(referencedValueNames);
		case 'kindTestValue':
			return value.kinds.flatMap(referencedValueNames);
		case 'sequenceValue':
			return value.expressions.flatMap(referencedValueNames);
		case 'assignmentValue':
			return [...referencedValueNames(value.target), ...referencedValueNames(value.value)];
		case 'subscriptValue':
			return [...referencedValueNames(value.object), ...referencedValueNames(value.index)];
		case 'arrowValue':
			return referencedValueNames(value.body).filter((name) => !value.parameters.some((parameter) => parameter.name === name));
		case 'objectValue':
			return value.members.flatMap(memberValuesOf).flatMap(referencedValueNames);
		case 'verbatimValue':
			return wordsOf(value.text);
		case 'stringValue':
		case 'numberValue':
		case 'nullValue':
		case 'booleanValue':
			return [];
	}
}

const PLAIN_STRING = /^[\x20-\x7e]*$/;

const printStringValue = (text: string): string => (PLAIN_STRING.test(text) && !/['\\]/.test(text) ? `'${text}'` : asciiJson(text));

export function needsReceiverParentheses(receiver: ValueExpression): boolean {
	return receiver.kind === 'assertedValue' || needsAssertedParentheses(receiver);
}

export function needsAssertedParentheses(asserted: ValueExpression): boolean {
	return asserted.kind === 'nullishValue' || asserted.kind === 'arrowValue' || asserted.kind === 'assignmentValue' || asserted.kind === 'kindTestValue';
}

const grouped = (value: ValueExpression, needs: (value: ValueExpression) => boolean): string => (needs(value) ? `(${printValueExpression(value)})` : printValueExpression(value));

const printObject = (value: ValueExpression): string => grouped(value, needsReceiverParentheses);

export function printValueExpression(value: ValueExpression): string {
	switch (value.kind) {
		case 'nameValue':
			return value.name;
		case 'memberValue':
			return `${printObject(value.object)}${value.optional === true ? '?.' : '.'}${value.property}`;
		case 'callValue':
			return `${printObject(value.callee)}${value.optional === true ? '?.' : ''}(${value.arguments.map(printValueExpression).join(', ')})`;
		case 'assertedValue':
			return `${grouped(value.expression, needsAssertedParentheses)} as ${value.type}`;
		case 'nonNullValue':
			return `${printObject(value.expression)}!`;
		case 'nullishValue':
			return `${printValueExpression(value.left)} ?? ${printValueExpression(value.right)}`;
		case 'spreadValue':
			return `...${printValueExpression(value.expression)}`;
		case 'newValue':
			return `new ${printObject(value.callee)}(${value.arguments.map(printValueExpression).join(', ')})`;
		case 'arrayValue':
			return `[${value.elements.map(printValueExpression).join(', ')}]`;
		case 'sequenceValue':
			return `(${value.expressions.map(printValueExpression).join(', ')})`;
		case 'assignmentValue':
			return `${printValueExpression(value.target)} = ${printValueExpression(value.value)}`;
		case 'subscriptValue':
			return `${printObject(value.object)}[${printValueExpression(value.index)}]`;
		case 'nullValue':
			return 'null';
		case 'booleanValue':
			return String(value.value);
		case 'arrowValue':
			return `(${value.parameters.map((parameter) => (parameter.type === undefined ? parameter.name : `${parameter.name}: ${parameter.type}`)).join(', ')}) => ${printValueExpression(value.body)}`;
		case 'kindTestValue':
			return `(kind: number) => { switch (kind) { ${value.kinds.map((kind) => `case ${printValueExpression(kind)}:`).join(' ')} return true; default: return false; } }`;
		case 'stringValue':
			return printStringValue(value.value);
		case 'verbatimValue':
			return value.text;
		case 'numberValue':
			return String(value.value);
		case 'objectValue': {
			const members = value.members.map((member) =>
				'spread' in member ? `...${printValueExpression(member.spread)}` : `${'computed' in member ? `[${printValueExpression(member.computed)}]` : printObjectKey(member.key)}: ${printValueExpression(member.value)}`
			);
			return `{ ${members.join(', ')} }${value.asConst ? ' as const' : ''}`;
		}
	}
}
