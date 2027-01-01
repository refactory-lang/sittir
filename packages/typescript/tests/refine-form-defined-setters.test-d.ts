/**
 * Type-level pins: a field a refine form pins has no `$with` setter.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const loose = await createEngine(typescript);
const strict = await createEngine(typescript, { api: 'strict' });

const object = loose.build.identifier('a');
const property = loose.build.identifier('b');
const declarators = [loose.build.variableDeclaratorPlain({ name: loose.build.identifier('x'), value: loose.build.identifier('y') })] as [
	ReturnType<typeof loose.build.variableDeclaratorPlain>
];

export function removedSettersAreErrors(): unknown[] {
	return [
		// @ts-expect-error the operator is chosen by the form builder
		loose.build.memberExpression({ object, property }).$with.operator,
		// @ts-expect-error the kind is chosen by the form builder
		loose.build.usingDeclaration({ variableDeclarators: declarators }).$with.kind,
		// @ts-expect-error the operator is chosen by the form builder
		strict.build.memberExpression({ object: strict.build.identifier('a'), operator: strict.kinds.Dot, property: strict.build.identifier('b') }).$with.operator
	];
}

export function otherSettersRemain(): unknown[] {
	return [loose.build.memberExpression({ object, property }).$with.object, loose.build.memberExpression({ object, property }).$with.property];
}
