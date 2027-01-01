/**
 * Type-level pins: a slot that admits an enum refuses a string literal equal to one of the enum's member texts, and
 * takes the member's kind id; a name that is no member text, and a `string` variable, pass.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const ts = await createEngine(typescript);

export function memberKindIdAdmitted(): unknown {
	return ts.build.typeAnnotation(ts.kinds.StringKeyword);
}

export function memberTextRefused(): void {
	// @ts-expect-error 'string' is the text of a member of predefined_type: pass the kind id
	ts.build.typeAnnotation('string');
}

export function otherNameAdmitted(): unknown {
	return ts.build.typeAnnotation('Shape');
}

export function stringVariableAdmitted(name: string): unknown {
	return ts.build.typeAnnotation(name);
}

export function configFormRefused(): void {
	// @ts-expect-error the config form's slot refuses the member text too
	ts.build.typeAnnotation({ type: 'string' });
}

export function configFormKindIdAdmitted(): unknown {
	return ts.build.typeAnnotation({ type: ts.kinds.StringKeyword });
}

export function configFormVariableAdmitted(name: string): unknown {
	return ts.build.typeAnnotation({ type: name });
}

export function scalarWithOptionsRefused(): void {
	// @ts-expect-error a scalar input before options refuses the member text
	ts.build.constraint('string');
}

export function scalarWithOptionsKindIdAdmitted(): unknown {
	return ts.build.constraint(ts.kinds.StringKeyword);
}

export function listItemsRefused(): void {
	// @ts-expect-error a positional list item refuses the member text
	ts.build.typeArguments('string');
	// @ts-expect-error a positional list item refuses the member text
	ts.build.types('string');
}

export function listItemsKindIdAdmitted(): unknown {
	return [ts.build.typeArguments(ts.kinds.StringKeyword), ts.build.types(ts.kinds.StringKeyword)];
}

export function hoistedConfigRefused(): void {
	// @ts-expect-error a hoisted scalar field refuses the member text
	ts.build.typeArguments({ types: 'string' });
	// @ts-expect-error a hoisted list field refuses the member text in an item
	ts.build.typeArguments({ types: ['string'] });
	// @ts-expect-error the wrapper's own field refuses the member text
	ts.build.propertySignature({ name: 'a', type: 'boolean' });
}

export function hoistedConfigKindIdAdmitted(name: string): unknown {
	return [
		ts.build.typeArguments({ types: [ts.kinds.StringKeyword] }),
		ts.build.propertySignature({ name: 'a', type: ts.kinds.BooleanKeyword }),
		ts.build.propertySignature({ name: 'a', type: name })
	];
}

export function variantRefused(): void {
	// @ts-expect-error a variant builder keeps its child's refusal
	ts.build.classHeritage.implementsClause('string');
	// @ts-expect-error and in a lone array
	ts.build.classHeritage.implementsClause(['string']);
}

export function variantKindIdAdmitted(): unknown {
	return ts.build.classHeritage.implementsClause(ts.kinds.StringKeyword);
}
