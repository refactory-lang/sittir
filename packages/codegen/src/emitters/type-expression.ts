import { asciiJson } from '../util/generated-source.ts';
import { isValidIdent } from '../util/identifier-shape.ts';
import type { FunctionParameter, IndexSignature, PredefinedTypeName, PropertyName, PropertySignature, TypeExpression } from './inputs/type-expression.ts';

export function hasTopLevelUnion(type: string): boolean {
	let depth = 0;
	for (let i = 0; i < type.length; i++) {
		const ch = type[i]!;
		if (ch === '<' || ch === '(' || ch === '{' || ch === '[') depth++;
		else if (ch === '>' || ch === ')' || ch === '}' || ch === ']') depth--;
		else if (depth === 0 && type.startsWith(' | ', i)) return true;
	}
	return false;
}

export function parenthesizeUnion(elemType: string): string {
	return hasTopLevelUnion(elemType) ? `(${elemType})` : elemType;
}

const PREDEFINED: ReadonlySet<string> = new Set<PredefinedTypeName>(['string', 'number', 'bigint', 'boolean', 'never', 'undefined', 'unknown', 'object']);

export const predefinedType = (name: PredefinedTypeName): TypeExpression => ({ kind: 'predefinedType', name });

export const typeIdentifier = (name: string): TypeExpression => (PREDEFINED.has(name) ? predefinedType(name as PredefinedTypeName) : { kind: 'typeIdentifier', name });

export const qualifiedIdentifier = (qualifier: string, name: string): TypeExpression => ({ kind: 'qualifiedIdentifier', qualifier, name });

export const genericType = (name: string, first: TypeExpression, ...rest: TypeExpression[]): TypeExpression => ({ kind: 'genericType', name, typeArguments: [first, ...rest] });

export function literalType(value: string | number | boolean | null): TypeExpression {
	if (typeof value === 'number' && !Number.isSafeInteger(value)) throw new Error(`a literal type holds a non-negative integer, not ${value}`);
	if (typeof value === 'number' && value < 0) throw new Error(`a literal type holds a non-negative integer, not ${value}`);
	return { kind: 'literalType', value };
}

export function unionType(members: readonly TypeExpression[]): TypeExpression {
	const [first, second, ...rest] = members;
	if (first === undefined) return predefinedType('never');
	if (second === undefined) return first;
	return { kind: 'unionType', members: [first, second, ...rest] };
}

export function intersectionType(first: TypeExpression, second: TypeExpression, ...rest: TypeExpression[]): TypeExpression {
	return { kind: 'intersectionType', members: [first, second, ...rest] };
}

export const objectType = (members: readonly PropertySignature[]): TypeExpression => ({ kind: 'objectType', members });

export const indexedObjectType = (index: IndexSignature, members: readonly PropertySignature[] = []): TypeExpression => ({ kind: 'objectType', members, index });

export const parenthesizedType = (type: TypeExpression): TypeExpression => ({ kind: 'parenthesizedType', type });

export function uniqueTypes(types: readonly TypeExpression[]): TypeExpression[] {
	return [...new Map(types.map((type) => [printTypeExpression(type), type])).values()];
}

export const lookupType = (type: TypeExpression, indexType: TypeExpression): TypeExpression => ({ kind: 'lookupType', type, indexType });

export const functionType = (returnType: TypeExpression, parameters: readonly FunctionParameter[] = []): TypeExpression => ({ kind: 'functionType', returnType, ...(parameters.length === 0 ? {} : { parameters }) });

export const arrayType = (element: TypeExpression): TypeExpression => ({ kind: 'arrayType', element });

export const tupleType = (elements: readonly TypeExpression[]): TypeExpression => ({ kind: 'tupleType', elements });

export const restType = (type: TypeExpression): TypeExpression => ({ kind: 'restType', type });

export const tupleParameter = (name: string, type: TypeExpression, marks: { readonly optional?: boolean; readonly rest?: boolean } = {}): TypeExpression => ({ kind: 'tupleParameter', name, type, ...(marks.optional === true ? { optional: true } : {}), ...(marks.rest === true ? { rest: true } : {}) });

export function readonlyType(type: TypeExpression): TypeExpression {
	if (type.kind !== 'arrayType' && type.kind !== 'tupleType') throw new Error(`a readonly type holds an array or a tuple, not a ${type.kind}`);
	return { kind: 'readonlyType', type };
}

export function needsOperandParentheses(operand: TypeExpression): boolean {
	if (operand.kind === 'unionType' || operand.kind === 'intersectionType' || operand.kind === 'functionType' || operand.kind === 'readonlyType' || operand.kind === 'keyofType') return true;
	return operand.kind === 'verbatimType' && parenthesizeUnion(operand.text) !== operand.text;
}

export const keyofType = (type: TypeExpression): TypeExpression => ({ kind: 'keyofType', type });

export const typeofType = (name: string): TypeExpression => ({ kind: 'typeofType', name });

export const verbatimType = (text: string): TypeExpression => ({ kind: 'verbatimType', text });

export const stringPropertyName = (value: string): PropertyName => ({ kind: 'stringPropertyName', value });

export const propertyName = (key: string): PropertyName => (isValidIdent(key) ? key : { kind: 'stringPropertyName', value: key });

export const stringUnionType = (values: readonly string[]): TypeExpression => unionType(values.map((value) => literalType(value)));

export function printSignatures(member: PropertySignature): readonly string[] {
	const name = printPropertyName(member.name);
	const read = printTypeExpression(member.type);
	if (member.write !== undefined) return [`get ${name}(): ${read}`, `set ${name}(value: ${printTypeExpression(member.write)})`];
	return [`${member.readonly === true ? 'readonly ' : ''}${name}${member.optional === true ? '?' : ''}: ${read}`];
}

export const printPropertyName = (name: PropertyName): string => (typeof name === 'string' ? name : name.kind === 'stringPropertyName' ? asciiJson(name.value) : `[${printTypeExpression(name.key)}]`);

export function computedPropertyName(key: TypeExpression): PropertyName {
	if (key.kind !== 'qualifiedIdentifier' && key.kind !== 'literalType') throw new Error(`a computed property name is a qualified identifier or a literal, not a ${key.kind}`);
	if (key.kind === 'literalType' && (typeof key.value === 'boolean' || key.value === null)) throw new Error('a computed property name is not a boolean or null literal');
	return { kind: 'computedPropertyName', key };
}

const grouped = (operand: TypeExpression): string => (needsOperandParentheses(operand) ? `(${printTypeExpression(operand)})` : printTypeExpression(operand));

const unionMember = (type: TypeExpression): string => (type.kind === 'functionType' ? `(${printTypeExpression(type)})` : printTypeExpression(type));

const operand = (type: TypeExpression): string => (type.kind === 'unionType' || type.kind === 'functionType' ? `(${printTypeExpression(type)})` : printTypeExpression(type));

export function childTypes(type: TypeExpression): readonly TypeExpression[] {
	switch (type.kind) {
		case 'genericType':
			return type.typeArguments;
		case 'arrayType':
			return [type.element];
		case 'tupleType':
			return type.elements;
		case 'restType':
		case 'tupleParameter':
		case 'readonlyType':
		case 'parenthesizedType':
		case 'keyofType':
			return [type.type];
		case 'functionType':
			return [...(type.parameters ?? []).map((parameter) => parameter.type), type.returnType];
		case 'lookupType':
			return [type.type, type.indexType];
		case 'unionType':
		case 'intersectionType':
			return type.members;
		case 'objectType':
			return [
				...(type.index === undefined ? [] : [type.index.indexType, type.index.type]),
				...type.members.flatMap((member) => [...(typeof member.name === 'object' && member.name.kind === 'computedPropertyName' ? [member.name.key] : []), member.type, ...(member.write === undefined ? [] : [member.write])])
			];
		case 'predefinedType':
		case 'typeIdentifier':
		case 'qualifiedIdentifier':
		case 'literalType':
		case 'typeofType':
		case 'verbatimType':
			return [];
	}
}

export function replaceTypeIdentifiers(type: TypeExpression, replace: (name: string) => TypeExpression | undefined): TypeExpression {
	const again = (inner: TypeExpression): TypeExpression => replaceTypeIdentifiers(inner, replace);
	switch (type.kind) {
		case 'typeIdentifier':
			return replace(type.name) ?? type;
		case 'genericType':
			return { ...type, typeArguments: type.typeArguments.map(again) as [TypeExpression, ...TypeExpression[]] };
		case 'unionType':
		case 'intersectionType':
			return { ...type, members: type.members.map(again) as [TypeExpression, TypeExpression, ...TypeExpression[]] };
		case 'objectType':
			return {
				...type,
				members: type.members.map((member) => ({ ...member, type: again(member.type), ...(member.write === undefined ? {} : { write: again(member.write) }) })),
				...(type.index === undefined ? {} : { index: { ...type.index, indexType: again(type.index.indexType), type: again(type.index.type) } })
			};
		case 'arrayType':
			return { ...type, element: again(type.element) };
		case 'tupleType':
			return { ...type, elements: type.elements.map(again) };
		case 'restType':
		case 'tupleParameter':
		case 'readonlyType':
		case 'parenthesizedType':
		case 'keyofType':
			return { ...type, type: again(type.type) };
		case 'functionType':
			return { ...type, ...(type.parameters === undefined ? {} : { parameters: type.parameters.map((parameter) => ({ ...parameter, type: again(parameter.type) })) }), returnType: again(type.returnType) };
		case 'lookupType':
			return { ...type, type: again(type.type), indexType: again(type.indexType) };
		case 'predefinedType':
		case 'qualifiedIdentifier':
		case 'literalType':
		case 'typeofType':
		case 'verbatimType':
			return type;
	}
}

export function verbatimTypeTexts(type: TypeExpression): string[] {
	return type.kind === 'verbatimType' ? [type.text] : childTypes(type).flatMap(verbatimTypeTexts);
}

const WORD = /(?<![.\w$])[A-Za-z_$][\w$]*/g;

export const wordsOf = (text: string): string[] => text.replaceAll('...', ' ').match(WORD) ?? [];

const QUALIFIER = /(?<![.\w$])[A-Za-z_$][\w$]*(?=\.)/g;

export const qualifiersOf = (text: string): string[] => text.replaceAll('...', ' ').match(QUALIFIER) ?? [];

export function referencedQualifiers(type: TypeExpression): string[] {
	const own = ((): string[] => {
		switch (type.kind) {
			case 'qualifiedIdentifier':
				return [type.qualifier.split('.')[0]!];
			case 'typeofType':
				return [type.name.split('.')[0]!];
			case 'typeIdentifier':
			case 'genericType':
				return type.name.includes('.') ? [type.name.split('.')[0]!] : [];
			case 'verbatimType':
				return qualifiersOf(type.text);
			default:
				return [];
		}
	})();
	return [...own, ...childTypes(type).flatMap(referencedQualifiers)];
}

export function referencedTypeNames(type: TypeExpression): string[] {
	const own = ((): string[] => {
		switch (type.kind) {
			case 'typeIdentifier':
				return [type.name];
			case 'genericType':
				return [type.name.split('.')[0]!];
			case 'qualifiedIdentifier':
				return [type.qualifier.split('.')[0]!];
			case 'typeofType':
				return [type.name.split('.')[0]!];
			case 'verbatimType':
				return wordsOf(type.text);
			default:
				return [];
		}
	})();
	return [...own, ...childTypes(type).flatMap(referencedTypeNames)];
}

export function printTypeExpression(type: TypeExpression): string {
	switch (type.kind) {
		case 'predefinedType':
		case 'typeIdentifier':
			return type.name;
		case 'qualifiedIdentifier':
			return `${type.qualifier}.${type.name}`;
		case 'genericType':
			return `${type.name}<${type.typeArguments.map(printTypeExpression).join(', ')}>`;
		case 'literalType':
			return typeof type.value === 'string' ? asciiJson(type.value) : String(type.value);
		case 'unionType':
			return type.members.map(unionMember).join(' | ');
		case 'intersectionType':
			return type.members.map(operand).join(' & ');
		case 'verbatimType':
			return type.text;
		case 'lookupType':
			return `${grouped(type.type)}[${printTypeExpression(type.indexType)}]`;
		case 'parenthesizedType':
			return `(${printTypeExpression(type.type)})`;
		case 'functionType':
			return `(${(type.parameters ?? []).map((parameter) => `${parameter.name}: ${printTypeExpression(parameter.type)}`).join(', ')}) => ${printTypeExpression(type.returnType)}`;
		case 'arrayType':
			return `${grouped(type.element)}[]`;
		case 'tupleType':
			return `[${type.elements.map(printTypeExpression).join(', ')}]`;
		case 'restType':
			return `...${printTypeExpression(type.type)}`;
		case 'tupleParameter':
			return `${type.rest === true ? '...' : ''}${type.name}${type.optional === true ? '?' : ''}: ${printTypeExpression(type.type)}`;
		case 'keyofType':
			return `keyof ${grouped(type.type)}`;
		case 'typeofType':
			return `typeof ${type.name}`;
		case 'readonlyType':
			return type.type.kind === 'arrayType' ? `readonly (${printTypeExpression(type.type.element)})[]` : `readonly ${printTypeExpression(type.type)}`;
		case 'objectType': {
			const index = type.index === undefined ? [] : [`${type.index.readonly === true ? 'readonly ' : ''}[${type.index.name}: ${printTypeExpression(type.index.indexType)}]: ${printTypeExpression(type.index.type)}`];
			const members = [...index, ...type.members.flatMap(printSignatures)];
			return members.length === 0 ? '{}' : `{ ${members.join('; ')} }`;
		}
	}
}
