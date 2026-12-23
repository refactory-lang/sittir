import type { TypeExpression } from './inputs/type-expression.ts';
import { genericType, intersectionType, literalType, objectType, parenthesizedType, predefinedType, printTypeExpression, propertyName, unionType, verbatimType } from './type-expression.ts';

export function omittableWithDefaultType(fullConfig: TypeExpression, pinnedProperties: readonly string[]): TypeExpression {
	const keys = unionType(pinnedProperties.map((name) => literalType(name)));
	const refused = objectType(pinnedProperties.map((name) => ({ name: propertyName(name), readonly: true, optional: true, type: predefinedType('never') })));
	return unionType([parenthesizedType(intersectionType(genericType('OmitEach', fullConfig, keys), refused)), fullConfig]);
}

export function omittableWithDefault(fullConfig: string, pinnedProperties: readonly string[]): string {
	return printTypeExpression(omittableWithDefaultType(verbatimType(fullConfig), pinnedProperties));
}
