import type { PropertyName, PropertySignature, TypeExpression } from '../inputs/type-expression.ts';
import { needsOperandParentheses } from '../type-expression.ts';
import { stringOf, type B, type Built, type TypeArgument } from './code.ts';

export type OperandPosition = 'element' | 'union' | 'intersection';

export interface VerbatimTypes {
	readonly read: (text: string) => TypeArgument;
	readonly groups: (node: TypeArgument, position: OperandPosition) => boolean;
}

const structuralGroups = (type: TypeExpression, position: OperandPosition): boolean => {
	if (position === 'element') return needsOperandParentheses(type);
	if (position === 'union') return type.kind === 'functionType';
	return type.kind === 'unionType' || type.kind === 'functionType';
};

const operandOf = (t: B, type: TypeExpression, position: OperandPosition, verbatim: VerbatimTypes | undefined): TypeArgument => {
	const node = typeNodeOf(t, type, verbatim);
	const grouped = type.kind === 'verbatimType' ? verbatim!.groups(node, position) : structuralGroups(type, position);
	return grouped ? t.parenthesizedType(node) : node;
};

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

type Signature = Built<B['propertySignature']> | Built<B['methodSignature']['getter']> | Built<B['methodSignature']['setter']>;

export const signaturesOf = (t: B, member: PropertySignature, verbatim?: VerbatimTypes): readonly Signature[] => {
	const annotated = (type: TypeExpression) => t.typeAnnotation(typeNodeOf(t, type, verbatim));
	if (member.write !== undefined) {
		return [
			t.methodSignature.getter({ name: propertyNameOf(t, member.name), type: annotated(member.type) }),
			t.methodSignature.setter({ name: propertyNameOf(t, member.name), parameter: t.setterParameter({ pattern: 'value', type: annotated(member.write) }) })
		];
	}
	return [
		t.propertySignature({
			...(member.readonly === true ? { readonly: true as const } : {}),
			name: propertyNameOf(t, member.name),
			...(member.optional === true ? { optional: true as const } : {}),
			type: annotated(member.type)
		})
	];
};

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
			return type.members.map((member) => operandOf(t, member, 'union', verbatim)).reduce((left, right) => t.unionType({ left, right }));
		case 'intersectionType':
			return type.members.map((member) => operandOf(t, member, 'intersection', verbatim)).reduce((left, right) => t.intersectionType({ left, right }));
		case 'verbatimType':
			if (verbatim === undefined) throw new Error('a verbatim type needs the verbatim reader');
			return verbatim.read(type.text);
		case 'lookupType':
			return t.lookupType({ type: operandOf(t, type.type, 'element', verbatim), indexType: typeNodeOf(t, type.indexType, verbatim) });
		case 'parenthesizedType':
			return t.parenthesizedType(typeNodeOf(t, type.type, verbatim));
		case 'functionType':
			return t.functionType({ parameters: t.formalParameters(), returnType: typeNodeOf(t, type.returnType, verbatim) });
		case 'arrayType': {
			return t.arrayType(operandOf(t, type.element, 'element', verbatim));
		}
		case 'tupleType': {
			const [first, ...rest] = type.elements.map((element) => typeNodeOf(t, element, verbatim));
			return first === undefined ? t.tupleType() : t.tupleType(first, ...rest);
		}
		case 'restType':
			return t.restType(typeNodeOf(t, type.type, verbatim));
		case 'readonlyType':
			return t.readonlyType(typeNodeOf(t, type.type, verbatim));
		case 'keyofType':
			return t.indexTypeQuery(operandOf(t, type.type, 'element', verbatim));
		case 'objectType':
			return t.objectType({ opening: '{', members: type.members.flatMap((member) => signaturesOf(t, member, verbatim)), closing: '}' });
	}
}
