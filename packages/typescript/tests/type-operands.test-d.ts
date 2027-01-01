/**
 * Type-level pin: a member or an operand of a type holds only what tsc's
 * grammar puts there without parentheses, so building one from a looser type
 * is an error where it is written, not other code when it renders.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import { createEngine } from '@semmetree/common';
import { Delimiter } from '@semmetree/common/utils';
import typescript from '../src/index.ts';

const { build } = await createEngine(typescript, { api: 'strict' });

const a = build.identifier('A');
const union = build.orTypeExpression(a, a);
const intersection = build.andTypeExpression(a, a);
const conditional = build.conditionalType({ checkType: a, extendsType: a, consequence: a, alternative: a });
const lambda = build.functionType({ parameters: build.formalParameters(), returnType: a });

build.orTypeExpression(intersection, build.readonlyType(build.arrayType(a)));
build.arrayType(build.parenthesizedType(union));
build.andTypeExpression(build.parenthesizedType(lambda), a);
build.parenthesizedType(conditional);
build.templateType(union);
build.templateType(lambda);

// @ts-expect-error a union inside a union takes parentheses
build.orTypeExpression(union, a);
// @ts-expect-error a function type inside a union takes parentheses
build.orTypeExpression(lambda, a);
// @ts-expect-error a conditional type inside a union takes parentheses
build.orTypeExpression(conditional, a);
// @ts-expect-error a union inside an intersection takes parentheses
build.andTypeExpression(union, a);
// @ts-expect-error an intersection inside an intersection takes parentheses
build.andTypeExpression(intersection, a);
// @ts-expect-error a union as an array's element takes parentheses
build.arrayType(union);
// @ts-expect-error a conditional type as an array's element takes parentheses
build.arrayType(conditional);
// @ts-expect-error a union after keyof takes parentheses
build.indexTypeQuery(union);
// @ts-expect-error a union after readonly takes parentheses
build.readonlyType(union);
// @ts-expect-error a function type after readonly takes parentheses
build.readonlyType(lambda);
// @ts-expect-error a union as a lookup's object takes parentheses
build.lookupType({ objectType: union, indexType: a });

build.orTypeExpression({ delimiter: Delimiter.Leading }, a, typescript.kinds.StringKeyword);
build.andTypeExpression({ delimiter: Delimiter.Leading }, [a, a]).$with.delimiter(Delimiter.None);
// @ts-expect-error a union ends with a member, never with its operator
build.orTypeExpression({ delimiter: Delimiter.Trailing }, a, a);
