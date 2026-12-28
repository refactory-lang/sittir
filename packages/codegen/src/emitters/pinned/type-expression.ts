import type { PropertyName, PropertySignature, PredefinedTypeName, TypeExpression } from '../inputs/type-expression.ts';
import { needsOperandParentheses } from '../type-expression.ts';
import { codeKit, stringOf, type B, type Built, type TypeArgument } from './code.ts';
import type { PinnedKinds } from './engine.ts';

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

const operandOf = (t: B, kinds: PinnedKinds, type: TypeExpression, position: OperandPosition, verbatim: VerbatimTypes | undefined): TypeArgument => {
	const node = typeNodeOf(t, kinds, type, verbatim);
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

export const signaturesOf = (t: B, kinds: PinnedKinds, member: PropertySignature, verbatim?: VerbatimTypes): readonly Signature[] => {
	const annotated = (type: TypeExpression) => t.typeAnnotation(typeNodeOf(t, kinds, type, verbatim));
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

const tupleMemberOf = (t: B, kinds: PinnedKinds, member: Extract<TypeExpression, { readonly kind: 'tupleParameter' }>, verbatim: VerbatimTypes | undefined) => {
	const type = t.typeAnnotation(typeNodeOf(t, kinds, member.type, verbatim));
	if (member.optional !== true) return t.tupleParameter({ name: member.rest === true ? t.restPattern(member.name) : member.name, type });
	if (member.rest === true) throw new Error(`a rest member is not optional: '${member.name}'`);
	return t.optionalTupleParameter({ name: member.name, type });
};

export function predefinedTypeOf(t: B, kinds: PinnedKinds, name: PredefinedTypeName | 'any') {
	switch (name) {
		case 'any':
			return kinds.AnyKeyword;
		case 'string':
			return kinds.StringKeyword;
		case 'number':
			return kinds.NumberKeyword;
		case 'boolean':
			return kinds.BooleanKeyword;
		case 'never':
			return kinds.NeverKeyword;
		case 'unknown':
			return kinds.UnknownKeyword;
		case 'object':
			return kinds.ObjectKeyword;
		case 'undefined':
			return t.literalType(t.undefined);
		case 'bigint':
			return name;
	}
}

export function typeNodeOf(t: B, kinds: PinnedKinds, type: TypeExpression, verbatim?: VerbatimTypes): TypeArgument {
	switch (type.kind) {
		case 'predefinedType':
			return predefinedTypeOf(t, kinds, type.name);
		case 'typeIdentifier':
			return type.name;
		case 'qualifiedIdentifier':
			return qualifiedNameOf(t, type.qualifier, type.name);
		case 'genericType': {
			const [first, ...rest] = type.typeArguments.map((argument) => typeNodeOf(t, kinds, argument, verbatim));
			const dot = type.name.lastIndexOf('.');
			const name = dot === -1 ? type.name : qualifiedNameOf(t, type.name.slice(0, dot), type.name.slice(dot + 1));
			return t.genericType({ type: name, typeArguments: t.typeArguments(first!, ...rest) });
		}
		case 'literalType':
			if (typeof type.value === 'string') return t.literalType(stringOf(t, type.value));
			if (type.value === null) return t.literalType(t.null);
			if (typeof type.value === 'number') return t.literalType(t.number.decimal(String(type.value)));
			return t.literalType(type.value ? t.true : t.false);
		case 'unionType':
			return codeKit(t, kinds).union(type.members.map((member) => operandOf(t, kinds, member, 'union', verbatim)));
		case 'intersectionType':
			return codeKit(t, kinds).intersection(type.members.map((member) => operandOf(t, kinds, member, 'intersection', verbatim)));
		case 'verbatimType':
			if (verbatim === undefined) throw new Error('a verbatim type needs the verbatim reader');
			return verbatim.read(type.text);
		case 'lookupType':
			return t.lookupType({ objectType: operandOf(t, kinds, type.type, 'element', verbatim), indexType: typeNodeOf(t, kinds, type.indexType, verbatim) });
		case 'parenthesizedType':
			return t.parenthesizedType(typeNodeOf(t, kinds, type.type, verbatim));
		case 'functionType': {
			const [first, ...rest] = (type.parameters ?? []).map((parameter) => t.requiredParameter({ name: parameter.name, type: t.typeAnnotation(typeNodeOf(t, kinds, parameter.type, verbatim)) }));
			const parameters = first === undefined ? t.formalParameters() : t.formalParameters(t.formalParametersElements(first, ...rest));
			return t.functionType({ parameters, returnType: typeNodeOf(t, kinds, type.returnType, verbatim) });
		}
		case 'arrayType': {
			return t.arrayType(operandOf(t, kinds, type.element, 'element', verbatim));
		}
		case 'tupleType': {
			const [first, ...rest] = type.elements.map((element) => (element.kind === 'tupleParameter' ? tupleMemberOf(t, kinds, element, verbatim) : typeNodeOf(t, kinds, element, verbatim)));
			return first === undefined ? t.tupleType() : t.tupleType(first, ...rest);
		}
		case 'restType':
			return t.restType(typeNodeOf(t, kinds, type.type, verbatim));
		case 'tupleParameter':
			throw new Error(`'${type.name}' is a tuple's member, not a type`);
		case 'readonlyType':
			return t.readonlyType(typeNodeOf(t, kinds, type.type, verbatim));
		case 'keyofType':
			return t.indexTypeQuery(operandOf(t, kinds, type.type, 'element', verbatim));
		case 'typeofType':
			return t.typeQuery({ expression: codeKit(t, kinds).queried(type.name.split('.')) });
		case 'objectType': {
			const index =
				type.index === undefined
					? []
					: [
							t.indexSignature({
								...(type.index.readonly === true ? { readonly: true as const } : {}),
								name: type.index.name,
								indexType: typeNodeOf(t, kinds, type.index.indexType, verbatim) as never,
								type: t.typeAnnotation(typeNodeOf(t, kinds, type.index.type, verbatim))
							})
						];
			return t.objectType({ opening: '{', members: [...index, ...type.members.flatMap((member) => signaturesOf(t, kinds, member, verbatim))] as never, closing: '}' });
		}
	}
}
