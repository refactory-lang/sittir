import type * as V from '../../types/src/vocabulary/index.ts';
import type { Modifier } from '../../types/src/vocabulary/utils.ts';
import type { RustMap } from '../src/portable/map.ts';

type Path = keyof V.Paths<RustMap>;
type At<P extends Path> = V.Read<RustMap, P>;
type In<P extends Path> = V.InputOf<V.Paths<RustMap>[P], RustMap>;

declare const name: At<'declaration.constant'>['name'];
declare const value: NonNullable<At<'expression.range.inclusive'>['start']>;
declare const type: NonNullable<At<'declaration.constant'>['type']>;
declare const attribute: NonNullable<At<'argument'>['attributes']>[number];

export const attributed: In<'argument'> = { $path: 'argument', attributes: [attribute], value };
// @ts-expect-error the portable argument is the attributed one, so it needs its attributes
export const bare: In<'argument'> = { $path: 'argument', value };

export const closed: In<'expression.range.inclusive'> = { $path: 'expression.range.inclusive', start: value, end: value };
// @ts-expect-error an inclusive range needs its end
export const unclosed: In<'expression.range.inclusive'> = { $path: 'expression.range.inclusive', start: value };
export const open: In<'expression.range'> = { $path: 'expression.range', start: value };

export const doc: In<'comment.block.doc.inner'> = { $path: 'comment.block.doc.inner', $value: '' };
// @ts-expect-error a block doc comment reads its text, an empty string where it holds none, so it needs its $value
export const undocumented: In<'comment.block.doc.inner'> = { $path: 'comment.block.doc.inner' };

export const typed: In<'declaration.constant'> = { $path: 'declaration.constant', name, type, value };
// @ts-expect-error a rust constant states its type
export const untyped: In<'declaration.constant'> = { $path: 'declaration.constant', name, value };

declare const fn: At<'declaration.function'>;
declare const abi: NonNullable<At<'declaration.function.extern'>['abi']>;
export const externed: In<'declaration.function.extern'> = { ...fn, $path: 'declaration.function.extern', abi };
// @ts-expect-error an extern function states one ABI
export const twice: In<'declaration.function.extern'> = { ...fn, $path: 'declaration.function.extern', abi: [abi, abi] };
// @ts-expect-error only an extern function states an ABI
export const abiAlone: In<'declaration.function'> = { ...fn, abi };
declare const reach: At<'declaration.function.public.restricted'>['path'];
export const reachingExtern: In<'declaration.function.extern.public.restricted'> = { ...fn, $path: 'declaration.function.extern.public.restricted', abi, path: reach };
// @ts-expect-error a restricted level names where it reaches
export const unreaching: In<'declaration.function.public.restricted'> = { ...fn, $path: 'declaration.function.public.restricted' };
// @ts-expect-error extern stands before the level in the path
export const levelFirst: Path = 'declaration.function.public.extern';

declare const lifetime: At<'declaration.type_parameter.lifetime'>['name'];
export const bounded: In<'declaration.type_parameter.lifetime'> = { $path: 'declaration.type_parameter.lifetime', name: lifetime, bounds: [lifetime] };
// @ts-expect-error a lifetime parameter takes no default
export const defaulted: In<'declaration.type_parameter.lifetime'> = { $path: 'declaration.type_parameter.lifetime', name: lifetime, default: type };
// @ts-expect-error a lifetime parameter is never const
export const constLifetime: In<'declaration.type_parameter.lifetime'> = { $path: 'declaration.type_parameter.lifetime', name: lifetime, $modifiers: ['const'] };
declare const fallback: NonNullable<At<'declaration.type_parameter.value'>['default']>;
export const constant: In<'declaration.type_parameter.value'> = { $path: 'declaration.type_parameter.value', name, type, default: fallback };
// @ts-expect-error a const generic takes no bounds
export const boundedConstant: In<'declaration.type_parameter.value'> = { $path: 'declaration.type_parameter.value', name, type, bounds: [type] };
// @ts-expect-error a const generic's const is its refinement, not a flag
export const flaggedConstant: In<'declaration.type_parameter.value'> = { $path: 'declaration.type_parameter.value', name, type, $modifiers: ['const'] };

declare const flag: Modifier;
declare const fnName: At<'declaration.function'>['name'];
export const asyncFunction: In<'declaration.function'> = { $path: 'declaration.function', name: fnName, parameters: [], statements: [], $modifiers: ['async', 'unsafe'] };
export const asyncPublic: In<'declaration.function.public'> = { $path: 'declaration.function.public', name: fnName, parameters: [], statements: [], $modifiers: ['async'] };
// @ts-expect-error static is no modifier: a method that takes no receiver is declaration.member.method.static
export const staticFunction: In<'declaration.function'> = { $path: 'declaration.function', name: fnName, parameters: [], statements: [], $modifiers: ['static'] };
// @ts-expect-error generator functions are a feature rust lacks
export const generatorFunction: In<'declaration.function'> = { $path: 'declaration.function', name: fnName, parameters: [], statements: [], $modifiers: ['generator'] };
// @ts-expect-error a flag is named in $modifiers, never written as a slot
export const slotFlag: In<'declaration.function'> = { $path: 'declaration.function', name: fnName, parameters: [], statements: [], async: flag };

export const readAsync: At<'declaration.function'>['$modifiers'] = ['async'];
// @ts-expect-error a read function carries no static
export const readStatic: At<'declaration.function'>['$modifiers'] = ['static'];
export const readReference: At<'declaration.parameter.receiver'>['$modifiers'] = ['reference', 'mutable'];

type Defaults = V.Contract<RustMap['features']>;
type NestedReceiver = Extract<NonNullable<V.Read<Defaults, 'declaration.function'>['receiver']>, { readonly $path: 'declaration.parameter.receiver' }>;
export const nestedReference: NestedReceiver = { $path: 'declaration.parameter.receiver', $modifiers: ['reference'] };
// @ts-expect-error a nested default carries its flags in $modifiers, never as a slot
export const nestedSlot: NestedReceiver = { $path: 'declaration.parameter.receiver', reference: flag };

declare const tupleMember: At<'type.expression.collection.tuple'>['elements'][number];
export const oneTupleMember: In<'type.expression.collection.tuple'> = { $path: 'type.expression.collection.tuple', elements: [tupleMember] };
// @ts-expect-error a tuple type holds at least one type
export const noTupleMembers: In<'type.expression.collection.tuple'> = { $path: 'type.expression.collection.tuple', elements: [] };
declare const callee: At<'expression.call'>['callee'];
export const plainCall: In<'expression.call'> = { $path: 'expression.call', callee, arguments: [], typeArguments: [] };

type Own<P extends Path> = V.PathInput<RustMap, P>;
export const lambda: Own<'expression.lambda'> = { parameters: [], body: 'b' };
export const lambdaBlock: Own<'expression.lambda'> = { parameters: [], statements: [], returnType: 'u8' };
// @ts-expect-error a closure has a body or statements
export const bodilessLambda: Own<'expression.lambda'> = { parameters: [] };
// @ts-expect-error a closure that states its return type has a block
export const returningLambda: Own<'expression.lambda'> = { parameters: [], body: 'b', returnType: 'u8' };
// @ts-expect-error a character holds its content
export const emptyCharacter: Own<'literal.character'> = { $path: 'literal.character' };
export const elseBlock: Own<'statement.if'> = { condition: 'a', statements: [], alternative: [{ $path: 'statement.block', statements: [] }] };
// @ts-expect-error an if has one alternative
export const twoAlternatives: Own<'statement.if'> = { condition: 'a', statements: [], alternative: [{ $path: 'statement.block', statements: [] }, { $path: 'statement.block', statements: [] }] };
// @ts-expect-error a receiver is a structure, never a text
export const textReceiver: Own<'declaration.member.method'> = { name: 'f', receiver: 'self', parameters: [], statements: [] };

declare const typeArguments: readonly { readonly argument: string }[];
export const genericCall: V.PathInput<RustMap, 'expression.call'> = { callee: 'f', arguments: [], typeArguments };
export const genericMember: V.PathInput<RustMap, 'expression.call.member'>['typeArguments'] = typeArguments;
export const genericQualified: V.PathInput<RustMap, 'expression.call.qualified'>['typeArguments'] = typeArguments;
