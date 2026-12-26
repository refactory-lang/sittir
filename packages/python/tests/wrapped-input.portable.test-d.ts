import type * as V from '../../types/src/vocabulary/index.ts';
import type * as T from '../src/types.ts';
import type { PythonMap } from '../src/portable/map.ts';

type Statement = NonNullable<V.BuildInput<PythonMap, 'file'>['statements']>[number];
type Member = NonNullable<V.BuildInput<PythonMap, 'declaration.type.class'>['members']>[number];
type Expression = V.BuildInput<PythonMap, 'expression.await'>['expression'];

declare const decorated: T.DecoratedDefinition.Bound;
declare const decoratedMember: T.DecoratedDefinitionClassDeclaration.Bound;
declare const plain: T.FunctionDefinition.Bound;

export const decoratedInFile: Statement = decorated;
export const plainInFile: Statement = plain;
export const decoratedInClass: Member = decoratedMember;
// @ts-expect-error a class holds the decorated definition of a member, not the one a file holds
export const fileDefinitionInClass: Member = decorated;
export const decoratedInNested: Statement = { $path: 'statement.if', condition: 'x', statements: [decorated] };
// @ts-expect-error an await holds no definition, so no decorated one either
export const decoratedAsExpression: Expression = decorated;

type Read = NonNullable<V.Read<PythonMap, 'file'>['statements']>[number];
// @ts-expect-error a read gives the function with its decorators, never the definition around it
export const decoratedRead: Read = decorated;
