import type { PropertyName, PropertySignature, TypeExpression } from '../inputs/type-expression.ts';
import { stringOf, type B, type TypeArgument } from './code.ts';

const propertyNameOf = (t: B, name: PropertyName) => {
	if (typeof name === 'string') return name;
	const { key } = name;
	if (key.kind === 'qualifiedIdentifier') return t.computedPropertyName(t.memberExpression({ object: t.identifier(key.qualifier), operator: '.', property: key.name }));
	return t.computedPropertyName(typeof key.value === 'string' ? stringOf(t, key.value) : t.number.decimal(String(key.value)));
};

const signatureOf = (t: B, member: PropertySignature) =>
	t.propertySignature({
		...(member.readonly === true ? { readonly: true as const } : {}),
		name: propertyNameOf(t, member.name),
		...(member.optional === true ? { optional: true as const } : {}),
		type: t.typeAnnotation(typeNodeOf(t, member.type))
	});

export function typeNodeOf(t: B, type: TypeExpression): TypeArgument {
	switch (type.kind) {
		case 'predefinedType':
		case 'typeIdentifier':
			return type.name;
		case 'qualifiedIdentifier':
			return t.qualifiedIdentifier({ qualifier: type.qualifier, name: type.name });
		case 'genericType': {
			const [first, ...rest] = type.typeArguments.map((argument) => typeNodeOf(t, argument));
			return t.genericType({ name: type.name, typeArguments: t.typeArguments(first!, ...rest) });
		}
		case 'literalType':
			if (typeof type.value === 'string') return t.literalType(stringOf(t, type.value));
			if (typeof type.value === 'number') return t.literalType(t.number.decimal(String(type.value)));
			return t.literalType(type.value ? t.true : t.false);
		case 'unionType':
			return type.members.map((member) => typeNodeOf(t, member)).reduce((left, right) => t.unionType({ left, right }));
		case 'intersectionType':
			return type.members.map((member) => (member.kind === 'unionType' ? t.parenthesizedType(typeNodeOf(t, member)) : typeNodeOf(t, member))).reduce((left, right) => t.intersectionType({ left, right }));
		case 'objectType':
			return t.objectType({ opening: '{', members: type.members.map((member) => signatureOf(t, member)), closing: '}' });
	}
}
