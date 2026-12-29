import type * as V from '../src/vocabulary/index.ts';
import type * as Read from '../src/vocabulary/read/index.ts';
import type { BoundTo, HasModule, Name, Named } from '../src/vocabulary/read/fields.ts';

type Check<T extends true> = T;
type Same<A, B> = [A, B] extends [B, A] ? true : false;
type Core = V.Contract<{}>;
type TypeImport = V.Type.Expression.Call.Import<Core>;
type Member = Read.Expression.Member<Core>;
type App = Read.Expression.Instantiation<Core>;
type FunctionResult = Read.Declaration.Function<Core>['result'];
type GetterResult = Read.Declaration.Member.Accessor.Getter<Core>['result'];

export type ModuleOnImport = Check<TypeImport extends HasModule ? true : false>;
export type RequiredModule = Check<{} extends Pick<TypeImport, 'module'> ? false : true>;
export type NoSource = Check<'source' extends keyof TypeImport ? false : true>;
export type MemberName = Check<Member extends Named ? true : false>;
export type NameRoute = Check<Same<Member['name'], BoundTo<'property'> | undefined>>;
export type AppName = Check<Same<App['name'], BoundTo<'function.name'> | undefined>>;
export type AppTarget = Check<Same<App['genericTarget'], BoundTo<'function'>>>;
export type FromReturn = Check<Same<FunctionResult, BoundTo<'returnType'> | undefined>>;
export type FromGetter = Check<Same<GetterResult, BoundTo<'type'> | undefined>>;
export type OperatorResult = Check<Same<Read.Declaration.Member.Operator<Core>['result'], BoundTo<'returnType'>>>;
export type PointerResult = Check<Same<Read.Type.Expression.Function.Pointer<Core>['result'], BoundTo<'returnType'>>>;
export type DelegateResult = Check<Same<Read.Declaration.Type.Delegate<Core>['result'], BoundTo<'returnType'>>>;
export type NotAnInput = Check<'result' extends keyof V.BuildInput<Core, 'declaration.function'> ? false : true>;
export type NotAChild = Check<'name' extends keyof V.Expression.Member<Core> ? false : true>;

type Parent = { readonly left?: string | number };
export type Unchanged = Check<Same<BoundTo<'left', Parent>, string | number>>;
export type Narrowed = Check<Same<BoundTo<'left', Parent, string>, string>>;
// @ts-expect-error a child cannot widen its inherited slot
export type Wider = BoundTo<'left', Parent, string | number | boolean>;
// @ts-expect-error a parent binding must name an existing key
export type UnknownKey = BoundTo<'lef', Parent>;

type ShiftMap = Omit<Core, 'overrides'> & {
	readonly overrides: { readonly 'expression.binary.shift.left': { readonly operand: 'x'; readonly count: 'n' } };
};
type Shift = Read.Expression.Binary.Shift.Left<ShiftMap>;
export type OperandPreserved = Check<Same<Shift['operand'], 'x' | undefined>>;
export type CountPreserved = Check<Same<Shift['count'], 'n' | undefined>>;

type ReceiverName = Read.Declaration.Parameter.Receiver<Core>['name'];
type LambdaName = Read.Expression.Lambda<Core>['name'];
export type ReceiverMeaning = Check<Same<ReceiverName, Name.Receiver>>;
export type LambdaMeaning = Check<Same<LambdaName, Name.Anonymous>>;
export type NotReceiverText = Check<ReceiverName extends string ? false : true>;
export type NoReceiverInput = Check<'name' extends keyof V.Declaration.Parameter.Receiver<Core> ? false : true>;
export type NoLambdaInput = Check<'name' extends keyof V.Expression.Lambda<Core> ? false : true>;
// @ts-expect-error a receiver is distinct from an anonymous form
export type DifferentMeanings = Check<Same<ReceiverName, LambdaName>>;
// @ts-expect-error a keyword spelling is not the receiver marker
export const receiverText: ReceiverName = 'this';
