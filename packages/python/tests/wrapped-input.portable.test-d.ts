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

type Expect<X extends true> = X;
type Equal<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;

declare const build: (typeof import('../src/portable/build.ts'))['portableBuild'];
declare const listed: readonly { readonly $path: 'attribute'; readonly path: 'd' }[];
declare const decorating: boolean;
declare const whole: V.PathInput<PythonMap, 'declaration.function'>;
declare const untyped: any;

const bare = build.declaration.function({ name: 'f', parameters: [], statements: ['pass'] });
const none = build.declaration.function({ name: 'f', parameters: [], statements: ['pass'], attributes: [] });
const one = build.declaration.function({ name: 'f', parameters: [], statements: ['pass'], attributes: [{ $path: 'attribute', path: 'd' }] });
const some = build.declaration.function({ name: 'f', parameters: [], statements: ['pass'], attributes: listed });
const either = build.declaration.function({ name: 'f', parameters: [], statements: ['pass'], attributes: decorating ? [{ $path: 'attribute', path: 'd' }] : undefined });
const open = build.declaration.function(whole as Extract<typeof whole, { readonly $path: 'declaration.function' }>);
const anything = build.declaration.function(untyped);
const nothing = build.declaration.function(untyped as never);
type Function = T.FunctionDefinition.Bound;
type Decorated = T.DecoratedDefinition.Bound;
export type ReturnedFunctions = [
	Expect<Equal<typeof bare, Function>>,
	Expect<Equal<typeof none, Function>>,
	Expect<Equal<typeof one, Decorated>>,
	Expect<Equal<typeof some, Function | Decorated>>,
	Expect<Equal<typeof either, Function | Decorated>>,
	Expect<Equal<typeof open, Function | Decorated>>,
	Expect<Equal<typeof anything, Function | Decorated>>,
	Expect<Equal<typeof nothing, Function | Decorated>>
];
export const reachesTheName = bare.name();

const method = build.declaration.member.method({ name: 'm', parameters: ['self'], statements: ['pass'] });
const overriding = build.declaration.member.method({ name: 'm', parameters: ['self'], statements: ['pass'], $modifiers: ['override'] });
const getter = build.declaration.member.accessor.getter({ name: 'm', statements: ['pass'] });
export type ReturnedMethods = [
	Expect<Equal<typeof method, T.MethodDeclaration.Bound>>,
	Expect<Equal<typeof overriding, T.DecoratedDefinitionClassDeclaration.Bound>>,
	Expect<Equal<typeof getter, T.DecoratedDefinitionClassDeclaration.Bound>>
];

// @ts-expect-error an unknown member is refused, as on every other builder
build.declaration.function({ name: 'f', parameters: [], statements: ['pass'], decorator: ['d'] });
// @ts-expect-error a slot refuses what it does not hold, beside a decorator too
build.declaration.function({ name: 'f', parameters: [], statements: [{ $path: 'clause.catch' }], attributes: [{ $path: 'attribute', path: 'd' }] });

const decoratedClass = build.declaration.type.class({ name: 'A', members: [], attributes: [{ $path: 'attribute', path: 'd' }] });
export type ReturnedClass = Expect<Equal<typeof decoratedClass, T.DecoratedDefinition.Bound>>;
export const classInFile: Statement = decoratedClass;
// @ts-expect-error a decorated class built by itself is the definition a file holds, which a class refuses at run time too
export const classInClass: Member = decoratedClass;
