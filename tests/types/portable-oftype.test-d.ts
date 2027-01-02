/**
 * `ofType` narrows by a portable kind to the kinds the view's language reads at or under its path, as the portable
 * guards narrow: a path the language does not read is refused, and so is a value that names no vocabulary path. A portable namespace narrows to the kinds the language reads under it, as its guard does. A kind id still
 * narrows to its kind. A keyword leaf is its kind id, in a walk and in a slot, and narrows by that id.
 *
 * Compile-time only: `pnpm run type-check:cross-language`.
 */

import type { Engine } from '@semmetree/types';
import type { RustAPI } from '@semmetree/rust';
import type { PythonAPI } from '@semmetree/python';
import type { TypescriptAPI } from '@semmetree/typescript';

type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
type Expect<_T extends true> = true;
type Item<V> = V extends Iterable<infer T> ? T : never;

declare const rs: Engine<RustAPI>;
declare const py: Engine<PythonAPI>;

const rustNodes = rs.parse('').$query().$descendants;
const pythonNodes = py.parse('').$query().$descendants;

const rustFunctions = rustNodes.ofType(rs.kinds.portable.declaration.function);
export type RustFunctions = Expect<Equals<Item<typeof rustFunctions>['$type'], typeof rs.kinds.FunctionItem | typeof rs.kinds.FunctionSignatureItem>>;

const pythonFunctions = pythonNodes.ofType(py.kinds.portable.declaration.function);
export type PythonFunctions = Expect<Equals<Item<typeof pythonFunctions>['$type'], typeof py.kinds.FunctionDefinition | typeof py.kinds.MethodDeclaration | typeof py.kinds.ConstructorDeclaration>>;

// @ts-expect-error python reads no public import
void py.kinds.portable.statement.import.public;
// @ts-expect-error a path of rust that python does not read
pythonNodes.ofType(rs.kinds.portable.statement.import.public);
export const publicImport: 'statement.import.public' = rs.kinds.portable.statement.import.public.$path;

const rustBlocks = rustNodes.ofType(rs.kinds.Block);
export type RustBlocks = Expect<Equals<Item<typeof rustBlocks>['$type'], typeof rs.kinds.Block>>;

const rustItems = rustNodes.ofType(rs.kinds.portable.declaration.function).ofType(rs.kinds.FunctionItem);
export type RustItems = Expect<Equals<Item<typeof rustItems>['$type'], typeof rs.kinds.FunctionItem>>;

const rustTrue = rustNodes.ofType(rs.kinds.TrueKeyword);
export type RustTrue = Expect<Equals<Item<typeof rustTrue>, typeof rs.kinds.TrueKeyword>>;

const rustBooleans = rustNodes.ofType(rs.kinds.portable.literal.boolean);
export type RustBooleans = Expect<Equals<Item<typeof rustBooleans>, typeof rs.kinds.TrueKeyword | typeof rs.kinds.FalseKeyword>>;

const constItems = rustNodes.ofType(rs.kinds.ConstItem);
declare const constItem: Item<typeof constItems>;
const constBool = constItem.$query().type.ofType(rs.kinds.BoolKeyword);
export type ConstBool = Expect<Equals<Item<typeof constBool>, typeof rs.kinds.BoolKeyword>>;
const constPrimitive = constItem.$query().type.ofType(rs.kinds.portable.type.primitive.boolean);
export type ConstPrimitive = Expect<Equals<Item<typeof constPrimitive>, typeof rs.kinds.BoolKeyword>>;

type Has<U, X> = [Extract<U, X>] extends [never] ? false : true;

const rustBooleanLiterals = rustNodes.ofType(rs.kinds.BooleanLiteral);
export type RustBooleanLiterals = Expect<Equals<Item<typeof rustBooleanLiterals>, typeof rs.kinds.TrueKeyword | typeof rs.kinds.FalseKeyword>>;

const rustPrimitives = rustNodes.ofType(rs.kinds.PrimitiveType);
export type RustPrimitivesAreIds = Expect<Equals<Extract<Item<typeof rustPrimitives>, object>, never>>;
export type RustPrimitivesHoldBool = Expect<Has<Item<typeof rustPrimitives>, typeof rs.kinds.BoolKeyword>>;
export type RustPrimitivesNotTrue = Expect<Equals<Has<Item<typeof rustPrimitives>, typeof rs.kinds.TrueKeyword>, false>>;

const constPrimitives = constItem.$query().type.ofType(rs.kinds.PrimitiveType);
export type ConstPrimitivesAreIds = Expect<Equals<Extract<Item<typeof constPrimitives>, object>, never>>;
export type ConstPrimitivesHoldBool = Expect<Has<Item<typeof constPrimitives>, typeof rs.kinds.BoolKeyword>>;

const rustLiterals = rustNodes.ofType(rs.kinds.Literal);
export type RustLiteralIds = Expect<Equals<Extract<Item<typeof rustLiterals>, number>, typeof rs.kinds.TrueKeyword | typeof rs.kinds.FalseKeyword>>;
export type RustLiteralStrings = Expect<Has<Item<typeof rustLiterals>, { readonly $type: typeof rs.kinds.StringLiteral }>>;
export type RustLiteralNoCalls = Expect<Equals<Has<Item<typeof rustLiterals>, { readonly $type: typeof rs.kinds.CallExpression }>, false>>;

const rustExpressions = rustNodes.ofType(rs.kinds.Expression);
export type RustExpressionCalls = Expect<Has<Item<typeof rustExpressions>, { readonly $type: typeof rs.kinds.CallExpression }>>;
export type RustExpressionNoItems = Expect<Equals<Has<Item<typeof rustExpressions>, { readonly $type: typeof rs.kinds.FunctionItem }>, false>>;

// @ts-expect-error a value that names no vocabulary path
rustNodes.ofType({ $path: 'nope' });

const rustMembers = rustNodes.ofType(rs.kinds.portable.declaration.member);
export type RustMembersHoldMethods = Expect<Has<Item<typeof rustMembers>, { readonly $type: typeof rs.kinds.MethodDeclaration }>>;
export type RustMembersHoldFields = Expect<Has<Item<typeof rustMembers>, { readonly $type: typeof rs.kinds.FieldDeclaration }>>;
export type RustMembersNoFunctions = Expect<Equals<Has<Item<typeof rustMembers>, { readonly $type: typeof rs.kinds.FunctionItem }>, false>>;

const pythonTypes = pythonNodes.ofType(py.kinds.portable.declaration.type);
export type PythonTypesAreClassesAndAliases = Expect<Equals<Item<typeof pythonTypes>['$type'], typeof py.kinds.ClassDefinition | typeof py.kinds.TypeAliasStatement>>;

export type LastOverloadTakesAPortableKind = Expect<Equals<typeof rs.kinds.portable.declaration.function extends Parameters<typeof rustNodes.ofType>[0] ? true : false, true>>;

const rustMethods = rustNodes.ofType(rs.kinds.portable.declaration.member.method);
void rustMethods.where((m) => m.is('static').and(m.is('async').not()).and(m.is('public')).and(m.is('public.restricted').not()));
// @ts-expect-error a value beneath another is named with the one above it
void rustMethods.where((m) => m.is('restricted'));
// @ts-expect-error java's value, which no rust method keeps
void rustMethods.where((m) => m.is('protected'));

declare const ts: Engine<TypescriptAPI>;
const tsMethods = ts.parse('').$query().$descendants.ofType(ts.kinds.portable.declaration.member.method);
void tsMethods.where((m) => m.is('static').and(m.is('private')));

// @ts-expect-error a decorator outside the node makes a python method static
void pythonNodes.ofType(py.kinds.MethodDeclaration).where((m) => m.is('static'));
