import { asciiJson } from '../util/generated-source.ts';
import type { ArrowParameter, ObjectValueMember, ValueExpression } from './inputs/value-expression.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import { wordsOf } from './type-expression.ts';
import { quoteKey } from './shared.ts';

export const nameValue = (name: string): ValueExpression => ({ kind: 'nameValue', name });

export const memberValue = (object: ValueExpression, property: string): ValueExpression => ({ kind: 'memberValue', object, property });

export const dottedValue = (namespace: string, name: string): ValueExpression => memberValue(nameValue(namespace), name);

export const callValue = (callee: ValueExpression, ...args: ValueExpression[]): ValueExpression => ({ kind: 'callValue', callee, arguments: args });

export const newValue = (callee: ValueExpression, ...args: ValueExpression[]): ValueExpression => ({ kind: 'newValue', callee, arguments: args });

export const arrowValue = (parameters: readonly ArrowParameter[], body: ValueExpression): ValueExpression => ({ kind: 'arrowValue', parameters, body });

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
		case 'memberValue':
			return verbatimValueTexts(value.object);
		case 'callValue':
		case 'newValue':
			return [...verbatimValueTexts(value.callee), ...value.arguments.flatMap(verbatimValueTexts)];
		case 'arrayValue':
			return value.elements.flatMap(verbatimValueTexts);
		case 'arrowValue':
			return verbatimValueTexts(value.body);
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
		case 'memberValue':
			return referencedValueNames(value.object);
		case 'callValue':
		case 'newValue':
			return [...referencedValueNames(value.callee), ...value.arguments.flatMap(referencedValueNames)];
		case 'arrayValue':
			return value.elements.flatMap(referencedValueNames);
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

export function printValueExpression(value: ValueExpression): string {
	switch (value.kind) {
		case 'nameValue':
			return value.name;
		case 'memberValue':
			return `${printValueExpression(value.object)}.${value.property}`;
		case 'callValue':
			return `${printValueExpression(value.callee)}(${value.arguments.map(printValueExpression).join(', ')})`;
		case 'newValue':
			return `new ${printValueExpression(value.callee)}(${value.arguments.map(printValueExpression).join(', ')})`;
		case 'arrayValue':
			return `[${value.elements.map(printValueExpression).join(', ')}]`;
		case 'subscriptValue':
			return `${printValueExpression(value.object)}[${printValueExpression(value.index)}]`;
		case 'nullValue':
			return 'null';
		case 'booleanValue':
			return String(value.value);
		case 'arrowValue':
			return `(${value.parameters.map((parameter) => `${parameter.name}: ${parameter.type}`).join(', ')}) => ${printValueExpression(value.body)}`;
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
