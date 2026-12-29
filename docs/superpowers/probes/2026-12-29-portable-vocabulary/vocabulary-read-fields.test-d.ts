import type * as V from '../src/vocabulary/index.ts';
import type * as Read from '../src/vocabulary/read/index.ts';
import type { RefinedBy } from '../src/vocabulary/utils.ts';
import type { BoundTo, HasModule, Name, Named, NameForm, SuppliesName } from '../src/vocabulary/read/fields.ts';

type Check<T extends true> = T;
type Same<A, B> = [A, B] extends [B, A] ? true : false;
type Core = V.Contract<{}>;
type TypeImport = V.Type.Expression.Call.Import<Core>;
type Member = Read.Expression.Member.Default<Core>;
type App = Read.Expression.Instantiation<Core>;
type FunctionResult = Read.Declaration.Function<Core>['result'];
type GetterResult = Read.Declaration.Member.Accessor.Getter<Core>['result'];

export type ModuleOnImport = Check<TypeImport extends HasModule ? true : false>;
export type RequiredModule = Check<{} extends Pick<TypeImport, 'module'> ? false : true>;
export type NoSource = Check<'source' extends keyof TypeImport ? false : true>;
export type MemberName = Check<Member extends Named ? true : false>;
export type NameRoute = Check<Same<Member['name'], BoundTo<'property'>>>;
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
	readonly overrides: {
		readonly 'expression.binary': { readonly left: 'other' };
		readonly 'expression.binary.shift.left': { readonly operand: 'x'; readonly count: 'n' };
	};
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

type Binary = V.Expression.Binary<ShiftMap, 'expression.binary.shift.left'>;
export type DirectLeft = Check<Same<BoundTo<'left', Binary>, 'x'>>;
export type DirectRight = Check<Same<BoundTo<'right', Binary>, 'n'>>;
type ConditionShift = Omit<Shift, 'left' | 'right'> & Pick<Binary, 'left' | 'right'>;
export type LeftRead = Check<Same<ConditionShift['left'], ConditionShift['operand']>>;
export type RightRead = Check<Same<ConditionShift['right'], ConditionShift['count']>>;
export type Isolated = Check<Same<V.Expression.Binary<ShiftMap>['left'], 'other' | undefined>>;
type ShiftInput = V.BuildInput<ShiftMap, 'expression.binary.shift.left'>;
export type NoInheritedInput = Check<Same<ShiftInput['left' | 'right'], undefined>>;
export type Reusable = Check<Shift extends ShiftInput ? true : false>;
// @ts-expect-error the original blocker cannot take a value
export const aliasOnly: ShiftInput = { $path: 'expression.binary.shift.left', left: 'x' };
type Qualified = V.BuildInput<Core, 'identifier.qualified'>;
export type PhysicalSegment = Check<'segment' extends keyof Qualified ? true : false>;
export type NoNameInput = Check<'name' extends keyof Qualified ? false : true>;
export type LastSegment = Check<Same<Read.Identifier.Qualified<Core>['name'], BoundTo<'segment.name'> | undefined>>;

export type IdentifierFamily = Check<Same<keyof Read.Identifier, '$path'>>;
export type NoHeadRole = Check<Same<SuppliesName<Read.Identifier>, false>>;
export type NoValueOnQualified = Check<'$value' extends keyof Read.Identifier.Qualified<Core> ? false : true>;
export type SimpleName = Check<Same<Read.Identifier.Simple['name'], BoundTo<'$value'>>>;
export type SimpleText = Check<Same<Read.Identifier.Simple['$value'], string>>;
export type SimpleRole = Check<SuppliesName<Read.Identifier.Simple>>;
export type QualifiedRole = Check<SuppliesName<Read.Identifier.Qualified<Core>>>;
export type NoLabelRole = Check<Same<SuppliesName<Read.Identifier<'identifier.label'>>, false>>;
export type NoLifetimeRole = Check<Same<SuppliesName<Read.Identifier<'identifier.lifetime'>>, false>>;
export type OrdinaryMember = Check<Same<Member['$path'], 'expression.member'>>;
export type OrdinaryReference = Check<
	Same<Read.Expression.MemberReference.Default<Core>['$path'], 'expression.member_reference'>
>;
export type NoTupleRole = Check<Same<SuppliesName<Read.Expression.Member.Indexed<Core>>, false>>;
export type NoConstructorRole = Check<Same<SuppliesName<Read.Expression.MemberReference.Constructor<Core>>, false>>;

type Method = V.Declaration.Member.Method<Core>;
type Form<K extends string, T> = RefinedBy<Method, { readonly $path: K } & T>;
type TextKey = { readonly $path: 'literal.string'; readonly elements: readonly ['f'] };
type NumberKey = { readonly $path: 'literal.number.integer'; readonly $value: 0 };
type Ordinary = Form<'declaration.member.method', NameForm.Default<'f'>>;
type Computed = Form<'declaration.member.method.computed', NameForm.Computed<'f'>>;
type Quoted = Form<'declaration.member.method.literal.string', NameForm.Literal.String<TextKey>>;
type Numeric = Form<'declaration.member.method.literal.number', NameForm.Literal.Number<NumberKey>>;
type BracketText = Form<'declaration.member.method.computed.literal', NameForm.Computed.Literal<TextKey>>;
type BracketNumber = Form<'declaration.member.method.computed.literal', NameForm.Computed.Literal<NumberKey>>;
export type FunctionPath = Check<Same<V.Declaration.Function<Core>['$path'], 'declaration.function'>>;
export type NoFunctionFact = Check<'nameForm' extends keyof V.Declaration.Function<Core> ? false : true>;
export type DefaultPath = Check<Same<Ordinary['$path'], 'declaration.member.method'>>;
export type SameData = Check<Same<Ordinary['name'], Computed['name']>>;
export type StaticNames = Check<Same<SuppliesName<Ordinary | Quoted | Numeric | BracketText | BracketNumber>, true>>;
export type PreservedText = Check<Same<Quoted['name'] | BracketText['name'], TextKey>>;
export type PreservedNumber = Check<Same<Numeric['name'] | BracketNumber['name'], NumberKey>>;
export type MixedOwner = Check<Same<SuppliesName<Method>, false>>;
export type NonParticipants = Check<
	Same<
		SuppliesName<
			| Computed
			| NameForm.Literal<TextKey>
			| Read.Expression.Member.Indexed<Core>
			| Read.Expression.MemberReference.Constructor<Core>
			| NameForm.Blank
			| NameForm.Destructured<readonly ['x', 'y']>
			| Read.Expression.Lambda<Core>
			| Read.Declaration.Parameter.Receiver<Core>
			| Read.Expression.Function<Core>
		>,
		false
	>
>;

export type NamedMember = Check<SuppliesName<Member>>;
export type NamedReference = Check<SuppliesName<Read.Expression.MemberReference.Default<Core>>>;
export type ActualDeclaration = Check<SuppliesName<V.Declaration.Function<Core>>>;
export type NoStructuralOptIn = Check<Same<SuppliesName<{ readonly name: 'f' }>, false>>;

type AccountedFor<Parent, Child, Restated extends keyof Parent> =
	Exclude<Restated, keyof Child> extends never ? true : false;
type Parameter = V.Declaration.Parameter<Core>;
type Receiver = Read.Declaration.Parameter.Receiver<Core>;
export type ComposedReceiver = Check<AccountedFor<Parameter, Receiver, 'name'>>;
// @ts-expect-error the physical owner alone cannot account for the restated name
export type MissingMeaning = Check<AccountedFor<Parameter, V.Declaration.Parameter.Receiver<Core>, 'name'>>;

type Resolves<T, K, Seen = never> = K extends Seen
	? false
	: K extends keyof T
		? NonNullable<T[K]> extends BoundTo<infer S extends string>
			? Resolves<T, S, K | Seen>
			: true
		: false;
export type MemberSource = Check<Resolves<Member, 'name'>>;
// @ts-expect-error the local slot must exist on this owner
export type MisspelledSource = Check<Resolves<{ property: string; name: BoundTo<'proprety'> }, 'name'>>;
// @ts-expect-error no physical child was consumed
export type LocalCycle = Check<Resolves<{ name: BoundTo<'alias'>; alias: BoundTo<'name'> }, 'name'>>;

// @ts-expect-error a number key cannot be backed by a string literal
export type WrongKeyKind = NameForm.Literal.Number<TextKey>;
// @ts-expect-error an identifier expression in brackets requires evaluation
export type UnresolvedKey = NameForm.Computed.Literal<{ readonly $path: 'identifier.simple'; readonly $value: 'f' }>;
