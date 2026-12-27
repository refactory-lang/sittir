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

type Expect<X extends true> = X;
type Equal<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;

declare const build: (typeof import('../src/portable/build.ts'))['portableBuild'];
declare const name: string | undefined;
declare const modifiers: readonly ('ambient' | 'async')[];

const loop = { condition: { $path: 'expression.parenthesized', expression: 'x' }, statements: [] } as const;
const plain = build.statement.loop.while({ ...loop });
const named = build.statement.loop.while({ ...loop, label: 'a' });
const maybe = build.statement.loop.while({ ...loop, label: name });
export type ReturnedLoops = [
	Expect<Equal<typeof plain, T.WhileStatement.Bound>>,
	Expect<Equal<typeof named, T.LabeledStatement.Bound>>,
	Expect<Equal<typeof maybe, T.WhileStatement.Bound | T.LabeledStatement.Bound>>
];

const signature = { name: 'f', parameters: [] } as const;
const declared = build.declaration.function.signature({ ...signature, $modifiers: ['ambient'] });
const asynchronous = build.declaration.function.signature({ ...signature, $modifiers: ['async'] });
const both = build.declaration.function.signature({ ...signature, $modifiers: ['async', 'ambient'] });
const unsure = build.declaration.function.signature({ ...signature, $modifiers: modifiers });
export type ReturnedSignatures = [
	Expect<Equal<typeof declared, T.AmbientDeclaration.Bound>>,
	Expect<Equal<typeof asynchronous, T.FunctionSignature.Bound>>,
	Expect<Equal<typeof both, T.AmbientDeclaration.Bound>>,
	Expect<Equal<typeof unsure, T.FunctionSignature.Bound | T.AmbientDeclaration.Bound>>
];

const method = build.declaration.member.method({ name: 'm', parameters: [], statements: [] });
const marked = build.declaration.member.method({ name: 'm', parameters: [], statements: [], attributes: [{ $path: 'attribute', path: 'd' }] });
export type ReturnedMethods = [Expect<Equal<typeof method, T.MethodDefinitionPlain.Bound>>, Expect<Equal<typeof marked, T.ClassBodyMemberMethod.Bound>>];
