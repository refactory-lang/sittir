import type * as V from '../../types/src/vocabulary/index.ts';
import type { portableBuild } from '../src/portable/build.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';

type Taking = { [P in keyof V.Paths<TypeScriptMap>]: 'parameters' extends keyof V.BuildInput<TypeScriptMap, P> ? P : never }[keyof V.Paths<TypeScriptMap>];
type In<P extends Taking> = V.BuildInput<TypeScriptMap, P> extends infer I ? (I extends { readonly parameters?: infer E } ? NonNullable<E> : never) : never;
type InSetter = NonNullable<V.BuildInput<TypeScriptMap, 'declaration.member.accessor.setter'>['parameter']>;

export const plain: In<'declaration.function'> = [{ $path: 'declaration.parameter', name: 'a' }];
export const optional: In<'declaration.function'> = [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['optional'] }];

export const level: In<'declaration.member.constructor'> = [{ $path: 'declaration.parameter.private', name: 'a' }];
export const levelAndReadonly: In<'declaration.member.constructor'> = [{ $path: 'declaration.parameter.private', name: 'a', $modifiers: ['readonly'] }];
export const readonlyAlone: In<'declaration.member.constructor'> = [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['readonly', 'override'] }];
export const inPrivateConstructor: In<'declaration.member.constructor.private'> = [{ $path: 'declaration.parameter.public', name: 'a', $modifiers: ['override'] }];

// @ts-expect-error a level declares a field, and only a constructor with a body has fields to declare
export const levelInFunction: In<'declaration.function'> = [{ $path: 'declaration.parameter.private', name: 'a' }];
// @ts-expect-error so does readonly
export const readonlyInFunction: In<'declaration.function'> = [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['readonly'] }];
// @ts-expect-error and override
export const overrideInFunction: In<'declaration.function'> = [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['override'] }];
// @ts-expect-error a constructor's signature has no body
export const levelInSignature: In<'declaration.member.constructor.signature'> = [{ $path: 'declaration.parameter.private', name: 'a' }];
// @ts-expect-error nor has a private one
export const readonlyInSignature: In<'declaration.member.constructor.signature.private'> = [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['readonly'] }];
// @ts-expect-error a method declares no field
export const levelInMethod: In<'declaration.member.method'> = [{ $path: 'declaration.parameter.protected', name: 'a' }];
// @ts-expect-error a method declares no field
export const readonlyInMethod: In<'declaration.member.method.private'> = [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['readonly'] }];
// @ts-expect-error a lambda declares no field
export const levelInLambda: In<'expression.lambda'> = [{ $path: 'declaration.parameter.public', name: 'a' }];
// @ts-expect-error a lambda declares no field
export const readonlyInLambda: In<'expression.lambda'> = [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['readonly'] }];
// @ts-expect-error a function expression declares no field
export const levelInExpression: In<'expression.function'> = [{ $path: 'declaration.parameter.private', name: 'a' }];
// @ts-expect-error a function type declares no field
export const levelInType: In<'type.expression.function'> = [{ $path: 'declaration.parameter.private', name: 'a' }];
// @ts-expect-error a function type declares no field
export const readonlyInType: In<'type.expression.function'> = [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['readonly'] }];

export const setter: InSetter = { $path: 'declaration.parameter', name: 'a' };
// @ts-expect-error a setter declares no field
export const levelInSetter: InSetter = { $path: 'declaration.parameter.private', name: 'a' };
// @ts-expect-error a setter declares no field
export const readonlyInSetter: InSetter = { $path: 'declaration.parameter', name: 'a', $modifiers: ['readonly'] };

declare const build: typeof portableBuild;
export const builtOptional = build.declaration.function({ name: 'f', statements: [], parameters: [{ name: 'a', $modifiers: ['optional'] }] });
export const builtInConstructor = build.declaration.member.constructor({ statements: [], parameters: [{ $path: 'declaration.parameter.private', name: 'a', $modifiers: ['readonly'] }] });
// @ts-expect-error a builder refuses readonly where its map does
export const builtReadonly = build.declaration.function({ name: 'f', statements: [], parameters: [{ name: 'a', $modifiers: ['readonly'] }] });
// @ts-expect-error and with the path written out
export const builtOverride = build.declaration.function({ name: 'f', statements: [], parameters: [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['override'] }] });
// @ts-expect-error and a level
export const builtLevel = build.declaration.function({ name: 'f', statements: [], parameters: [{ $path: 'declaration.parameter.private', name: 'a' }] });
// @ts-expect-error a lambda's builder does too
export const builtInLambda = build.expression.lambda({ body: 'a', parameters: [{ $path: 'declaration.parameter', name: 'a', $modifiers: ['override'] }] });
