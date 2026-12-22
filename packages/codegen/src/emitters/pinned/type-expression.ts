import type { PropertyName, PropertySignature, TypeExpression } from '../inputs/type-expression.ts';
import { needsOperandParentheses } from '../type-expression.ts';
import { stringOf, type B, type TypeArgument } from './code.ts';

export type VerbatimTypes = (text: string) => TypeArgument;

const propertyNameOf = (t: B, name: PropertyName) => {
	if (typeof name === 'string') return name;
	if (name.kind === 'stringPropertyName') return stringOf(t, name.value);
	const { key } = name;
	if (key.kind === 'qualifiedIdentifier') return t.computedPropertyName(t.memberExpression({ object: t.identifier(key.qualifier), operator: '.', property: key.name }));
	return t.computedPropertyName(typeof key.value === 'string' ? stringOf(t, key.value) : t.number.decimal(String(key.value)));
};

const qualifiedNameOf = (t: B, qualifier: string, name: string): ReturnType<B['qualifiedIdentifier']> => {
	const dot = qualifier.lastIndexOf('.');
	return t.qualifiedIdentifier({ qualifier: dot === -1 ? qualifier : qualifiedNameOf(t, qualifier.slice(0, dot), qualifier.slice(dot + 1)), name });
};

export const signatureOf = (t: B, member: PropertySignature, verbatim?: VerbatimTypes) =>
	t.propertySignature({
		...(member.readonly === true ? { readonly: true as const } : {}),
		name: propertyNameOf(t, member.name),
		...(member.optional === true ? { optional: true as const } : {}),
		type: t.typeAnnotation(typeNodeOf(t, member.type, verbatim))
	});

export function typeNodeOf(t: B, type: TypeExpression, verbatim?: VerbatimTypes): TypeArgument {
	switch (type.kind) {
		case 'predefinedType':
		case 'typeIdentifier':
			return type.name;
		case 'qualifiedIdentifier':
			return qualifiedNameOf(t, type.qualifier, type.name);
		case 'genericType': {
			const [first, ...rest] = type.typeArguments.map((argument) => typeNodeOf(t, argument, verbatim));
			return t.genericType({ name: type.name, typeArguments: t.typeArguments(first!, ...rest) });
		}
		case 'literalType':
			if (typeof type.value === 'string') return t.literalType(stringOf(t, type.value));
			if (type.value === null) return t.literalType(t.null);
			if (typeof type.value === 'number') return t.literalType(t.number.decimal(String(type.value)));
			return t.literalType(type.value ? t.true : t.false);
		case 'unionType':
			return type.members.map((member) => (member.kind === 'functionType' ? t.parenthesizedType(typeNodeOf(t, member, verbatim)) : typeNodeOf(t, member, verbatim))).reduce((left, right) => t.unionType({ left, right }));
		case 'intersectionType':
			return type.members.map((member) => (member.kind === 'unionType' || member.kind === 'functionType' ? t.parenthesizedType(typeNodeOf(t, member, verbatim)) : typeNodeOf(t, member, verbatim))).reduce((left, right) => t.intersectionType({ left, right }));
		case 'verbatimType':
			if (verbatim === undefined) throw new Error('a verbatim type needs the verbatim reader');
			return verbatim(type.text);
		case 'lookupType':
			const object = typeNodeOf(t, type.type, verbatim);
			return t.lookupType({ type: needsOperandParentheses(type.type) ? t.parenthesizedType(object) : object, indexType: typeNodeOf(t, type.indexType, verbatim) });
		case 'parenthesizedType':
			return t.parenthesizedType(typeNodeOf(t, type.type, verbatim));
		case 'functionType':
			return t.functionType({ parameters: t.formalParameters(), returnType: typeNodeOf(t, type.returnType, verbatim) });
		case 'arrayType': {
			const element = typeNodeOf(t, type.element, verbatim);
			return t.arrayType(needsOperandParentheses(type.element) ? t.parenthesizedType(element) : element);
		}
		case 'tupleType': {
			const [first, ...rest] = type.elements.map((element) => typeNodeOf(t, element, verbatim));
			return first === undefined ? t.tupleType() : t.tupleType(first, ...rest);
		}
		case 'restType':
			return t.restType(typeNodeOf(t, type.type, verbatim));
		case 'readonlyType':
			return t.readonlyType(typeNodeOf(t, type.type, verbatim));
		case 'objectType':
			return t.objectType({ opening: '{', members: type.members.map((member) => signatureOf(t, member, verbatim)), closing: '}' });
	}
}
