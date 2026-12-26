import type * as V from '../../types/src/vocabulary/index.ts';
import type * as T from '../src/types.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';

type Statement = NonNullable<V.BuildInput<TypeScriptMap, 'file'>['statements']>[number];
type Member = NonNullable<V.BuildInput<TypeScriptMap, 'declaration.type.class'>['members']>[number];

declare const ambient: T.AmbientDeclaration.Bound;
declare const labeled: T.LabeledStatement.Bound;
declare const decorated: T.ClassBodyMemberMethod.Bound;

export const ambientInFile: Statement = ambient;
export const labeledInFile: Statement = labeled;
export const decoratedInClass: Member = decorated;
export const labeledInNested: Statement = { $path: 'statement.block', statements: [labeled] };
// @ts-expect-error a class holds no labeled statement
export const labeledInClass: Member = labeled;
// @ts-expect-error a file holds no class member
export const decoratedInFile: Statement = decorated;
