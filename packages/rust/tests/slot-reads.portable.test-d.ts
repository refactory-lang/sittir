import type * as V from '../../types/src/vocabulary/index.ts';
import type { RustMap } from '../src/portable/map.ts';

type PathIn<T> = T extends { readonly $path: infer P } ? P : never;
type Read = V.Read<RustMap, 'declaration.member.method'>;
type InParameters = Extract<PathIn<Read['parameters'][number]>, 'declaration.parameter.receiver'>;
type InReceiver = Extract<PathIn<NonNullable<Read['receiver']>>, 'declaration.parameter.receiver'>;

export const parametersHoldNoReceiver: [InParameters] extends [never] ? true : false = true;
export const receiverHoldsIt: [InReceiver] extends [never] ? true : false = false;

type ReadAt<T, P> = Extract<T, { readonly $path: P }>;
type Holds<T, P> = [ReadAt<T, P>] extends [never] ? false : true;
type InType = ReadAt<V.Read<RustMap, 'declaration.constant'>['type'], 'identifier.qualified'>;
type InCall = ReadAt<V.Read<RustMap, 'expression.call.qualified'>['callee'], 'identifier.qualified'>;

export const typeQualifiedByGeneric: Holds<NonNullable<InType['qualifier']>, 'type.expression.instantiation'> = true;
export const callQualifiedByNoGeneric: Holds<NonNullable<InCall['qualifier']>, 'type.expression.instantiation'> = false;

type Callee = 'expression.member' | 'identifier.qualified';
type CalleeOf<P extends 'expression.call' | 'expression.call.member' | 'expression.call.qualified'> = Extract<PathIn<V.Read<RustMap, P>['callee']>, Callee>;
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

export const plainCallTakesNeither: Same<CalleeOf<'expression.call'>, never> = true;
export const memberCallTakesAMember: Same<CalleeOf<'expression.call.member'>, 'expression.member'> = true;
export const qualifiedCallTakesAQualifiedName: Same<CalleeOf<'expression.call.qualified'>, 'identifier.qualified'> = true;

type FieldName<P extends 'declaration.member.enum_member.struct' | 'declaration.member.enum_member.tuple'> = ReadAt<NonNullable<V.Read<RustMap, P>['fields']>[number], 'declaration.member.field'>['name'];

export const structMemberFieldsAreNamed: undefined extends FieldName<'declaration.member.enum_member.struct'> ? true : false = false;
export const tupleMemberFieldsAreNot: FieldName<'declaration.member.enum_member.tuple'> = undefined;
export const plainMemberHasNoFields: [NonNullable<V.Read<RustMap, 'declaration.member.enum_member.public'>['fields']>[number]] extends [never] ? true : false = true;
