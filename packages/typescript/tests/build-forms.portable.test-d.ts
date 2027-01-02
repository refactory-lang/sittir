import type * as V from '../../types/src/vocabulary/index.ts';
import type { TypeScriptMap } from '../src/portable/map.ts';

type Path = keyof V.Paths<TypeScriptMap>;
type At<P extends Path> = V.Read<TypeScriptMap, P>;
type In<P extends Path> = V.InputOf<V.Paths<TypeScriptMap>[P], TypeScriptMap>;

declare const sequence: At<'expression.sequence'>;

export const grouped: In<'expression.parenthesized'> = { $path: 'expression.parenthesized', expression: sequence };

type Build<P extends Path> = V.BuildInput<TypeScriptMap, P>;
type Own<P extends Path> = V.PathInput<TypeScriptMap, P>;

declare const instantiated: At<'type.expression.instantiation'>;
export const extendsName: Build<'declaration.type.class'>['extends'] = 'B';
export const extendsInstantiation: Build<'declaration.type.class'>['extends'] = instantiated;
// @ts-expect-error a class extends one class
export const extendsSeveral: Build<'declaration.type.class'>['extends'] = ['A', 'B'];

declare const qualified: At<'identifier.qualified'>;
// @ts-expect-error a class is named by an identifier, never by a.b
export const qualifiedClassName: Build<'declaration.type.class'>['name'] = qualified;
// @ts-expect-error a parenthesized expression has no type
export const typedGroup: Build<'expression.parenthesized'> = { $path: 'expression.parenthesized', expression: sequence, type: 'T' };

export const caught: Own<'clause.catch'> = { name: 'e', type: 'unknown', statements: [] };
export const uncaught: Own<'clause.catch'> = { statements: [] };
// @ts-expect-error a catch types the name it binds, so its type needs the name
export const typedUnnamed: Own<'clause.catch'> = { type: 'unknown', statements: [] };

export const called: Own<'attribute'> = { path: 'a', typeArguments: ['T'], arguments: [] };
// @ts-expect-error type arguments belong to the call, which has its arguments
export const uncalled: Own<'attribute'> = { path: 'a', typeArguments: ['T'] };
// @ts-expect-error an attribute names its path or holds an expression
export const nameless: Own<'attribute'> = { $path: 'attribute' };

export const arrow: Own<'expression.lambda'> = { parameters: 'a', body: 'b' };
export const arrowBlock: Own<'expression.lambda'> = { parameters: [], statements: [] };
// @ts-expect-error a lambda has a body or statements
export const bodiless: Own<'expression.lambda'> = { parameters: [] };
// @ts-expect-error a lambda states its parameters, an empty list where it has none
export const parameterless: Own<'expression.lambda'> = { body: 'b' };
// @ts-expect-error a lambda has a body or statements, never both
export const twoBodies: Own<'expression.lambda'> = { parameters: [], body: 'b', statements: ['c'] };

// @ts-expect-error a default export holds a declaration
export const emptyDefault: Own<'statement.export.default'> = { $path: 'statement.export.default' };
// @ts-expect-error an assignment exports a value
export const emptyAssignment: Own<'statement.export.assignment'> = { $path: 'statement.export.assignment' };

export const bounded: Own<'declaration.type_parameter'> = { name: 'T', bounds: ['A'] };
// @ts-expect-error a type parameter extends one type
export const twiceBounded: Own<'declaration.type_parameter'> = { name: 'T', bounds: ['A', 'B'] };
declare const names: readonly string[];
export const manyBounds: Own<'declaration.type_parameter'> = { name: 'T', bounds: names };
export const mappedBounds: Own<'declaration.type_parameter'> = { name: 'T', bounds: ['A'].map((name) => name) };
declare const parameterRead: At<'declaration.type_parameter'>;
export const boundRead: boolean | undefined = parameterRead.bounds?.includes('A');
// @ts-expect-error a case has one label
export const twoLabels: Own<'clause.case.switch'> = { labels: ['a', 'b'], statements: [] };
export const caughtOne: Own<'clause.catch'> = { name: 'e', type: ['E'], statements: [] };
export const caughtNone: Own<'clause.catch'> = { name: 'e', type: [], statements: [] };
export const caughtMany: Own<'clause.catch'> = { name: 'e', type: names, statements: [] };
// @ts-expect-error a catch clause names one type
export const caughtTwo: Own<'clause.catch'> = { name: 'e', type: ['E', 'F'], statements: [] };
export const metaRead: At<'expression.meta'> = 'import.meta';
// @ts-expect-error a try has one catch
export const twoHandlers: Own<'statement.try'> = { statements: [], handlers: [{ statements: [] }, { statements: [] }] };

export const privateField: Own<'declaration.member.field.private_name'> = { name: 'x', $modifiers: ['readonly'] };
// @ts-expect-error a private name is never computed
export const computedPrivate: Own<'declaration.member.field.private_name'> = { name: { $path: 'identifier.computed', expression: 'x' } };
// @ts-expect-error a private name is stated in the path, never as a flag of the member
export const flaggedPrivate: Own<'declaration.member.field'> = { name: 'x', $modifiers: ['privateName'] };
export const privateMethods: readonly Path[] = ['declaration.member.method.private_name', 'declaration.member.method.static.private_name'];
// @ts-expect-error a private member is never abstract
export const abstractPrivate: Path = 'declaration.member.method.signature.abstract.private_name';
// @ts-expect-error a constructor takes no private name
export const privateConstructor: Path = 'declaration.member.constructor.private_name';
