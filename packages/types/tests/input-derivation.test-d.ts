import type * as V from '../src/vocabulary/index.ts';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;
type Admits<I, T> = [T] extends [I] ? true : false;

interface Fixture<I extends object = { readonly 'identifier.simple': string }> extends V.GrammarMap {
	readonly features: V.PythonFeatures;
	readonly overrides: {
		readonly 'declaration.constant': {
			readonly name: V.Read<Fixture<I>, 'identifier.simple'>;
			readonly $forms:
				| V.Form<'name' | 'value', 'type'>
				| V.Form<'name' | 'type', 'value'>
				| V.Form<'name' | 'type' | 'value'>;
		};
		readonly 'expression.binary': {
			readonly left: V.Read<Fixture<I>, 'literal.number.integer'> | V.Read<Fixture<I>, 'identifier.simple'>;
			readonly operator: '+' | '-';
			readonly $forms:
				| V.Form<'left', never, { readonly left: V.Read<Fixture<I>, 'literal.number.integer'> }>
				| V.Form<never, 'left'>;
		};
		readonly 'literal.boolean': { readonly $forms: V.Form<never, never, { readonly $value: true }> };
	};
	readonly inputs: I;
}

type Textless = Fixture<{}>;

export type FixtureFits = V.Assert<V.Fits<Fixture>>;

type Constant = V.InputOf<V.Declaration.Constant<Fixture>, Fixture>;
type Binary = V.InputOf<V.Expression.Binary<Fixture>, Fixture>;

declare const name: V.Read<Fixture, 'identifier.simple'>;
declare const integer: V.Read<Fixture, 'literal.number.integer'>;
declare const type: NonNullable<V.Declaration.Constant<Fixture>['type']>;

export const assigned: Constant = { $path: 'declaration.constant', name, value: integer };
export const annotated: Constant = { $path: 'declaration.constant', name, type };
export const both: Constant = { $path: 'declaration.constant', name, type, value: integer };
// @ts-expect-error a constant states its value, its type or both
export const neither: Constant = { $path: 'declaration.constant', name };
// @ts-expect-error a read constant states its value, its type or both
export const readNeither: V.Read<Fixture, 'declaration.constant'> = { $path: 'declaration.constant', name };

export const textBuilt: Constant = { $path: 'declaration.constant', name: 'x', value: integer };
// @ts-expect-error a slot whose paths the grammar builds from no text refuses bare text
export const textless: V.InputOf<V.Declaration.Constant<Textless>, Textless> = { $path: 'declaration.constant', name: 'x', value: integer };

export const token: Binary = { $path: 'expression.binary', operator: '+' };
// @ts-expect-error a token slot takes its text, never a kind id
export const kindId: Binary = { $path: 'expression.binary', operator: 7 };
// @ts-expect-error a token slot takes only the texts the grammar reads at it
export const unread: Binary = { $path: 'expression.binary', operator: '*' };

export const narrowed: Binary = { $path: 'expression.binary', left: integer };
// @ts-expect-error a slot a form narrows refuses a value outside the narrowed set
export const outsideNarrowed: Binary = { $path: 'expression.binary', left: name };

export type BooleanFormNarrowsTheValue = Expect<Equal<V.Read<Fixture, 'literal.boolean'>['$value'], true>>;

export type ReadFitsInput = Expect<Admits<Constant, V.Read<Fixture, 'declaration.constant'>>>;

export type NarrowedReadFitsInput = Expect<Admits<Binary, V.Read<Fixture, 'expression.binary'>>>;

export type ReadOfHoldsTheFormedRead = Expect<
	Equal<Extract<V.ReadOf<Fixture>, { readonly $path: 'declaration.constant' }>, V.Read<Fixture, 'declaration.constant'>>
>;

type Agnostic = V.Contract<V.PythonFeatures>;

export const contractText: V.InputOf<V.Declaration.Constant<Agnostic>, Agnostic> = { $path: 'declaration.constant', name: 'x' };

interface Misnarrowed extends V.GrammarMap {
	readonly features: V.PythonFeatures;
	readonly overrides: {
		readonly 'expression.binary': {
			readonly left: V.Read<Misnarrowed, 'literal.number.integer'>;
			readonly $forms: V.Form<'left', never, { readonly left: V.Read<Misnarrowed, 'identifier.simple'> }>;
		};
	};
	readonly inputs: {};
}

// @ts-expect-error a form narrowing a slot beyond the slot's override does not fit
export type MisnarrowedFits = V.Assert<V.Fits<Misnarrowed>>;

interface Needing<F> extends V.GrammarMap {
	readonly features: V.PythonFeatures;
	readonly overrides: { readonly 'statement.block': { readonly statements: V.Read<Needing<F>, 'statement.return'>; readonly $forms: F } };
	readonly inputs: {};
}

type BlockNeeding<F> = V.InputOf<V.Statement.Block<Needing<F>>, Needing<F>>;
type One = V.Form<never, never, {}, 'statements'>;
type Two = V.Form<never, never, {}, never, 'statements'>;

export const oneWhereOneIsNeeded: BlockNeeding<One> = { $path: 'statement.block', statements: [{ $path: 'statement.return' }] };
// @ts-expect-error a list that needs one item refuses none
export const noneWhereOneIsNeeded: BlockNeeding<One> = { $path: 'statement.block', statements: [] };
export const twoWhereTwoAreNeeded: BlockNeeding<Two> = { $path: 'statement.block', statements: [{ $path: 'statement.return' }, { $path: 'statement.return' }] };
// @ts-expect-error a list that needs two items refuses one
export const oneWhereTwoAreNeeded: BlockNeeding<Two> = { $path: 'statement.block', statements: [{ $path: 'statement.return' }] };
// @ts-expect-error a list that needs two items is stated
export const unstatedWhereTwoAreNeeded: BlockNeeding<Two> = { $path: 'statement.block' };

interface Decides extends V.GrammarMap {
	readonly features: V.PythonFeatures;
	readonly overrides: {
		readonly 'clause.catch': {
			readonly name: V.Read<Decides, 'identifier.simple'>;
			readonly statements: V.Read<Decides, 'statement.block'>;
		};
		readonly 'statement.block': { readonly statements: V.Read<Decides, 'statement.return'> | V.Read<Decides, 'statement.block'> };
	};
	readonly inputs: { readonly 'identifier.simple': string };
	readonly decided: { readonly 'clause.catch': { readonly statements: 'statement.block' } };
}

type DecidedCatch = V.InputOf<V.Clause.Catch<Decides>, Decides>;

export const decidedStatement: DecidedCatch = { $path: 'clause.catch', name: 'e', statements: [{ statements: [{ $path: 'statement.return' }] }] };
export const statedStatement: DecidedCatch = { $path: 'clause.catch', name: 'e', statements: [{ $path: 'statement.block', statements: [] }] };
// @ts-expect-error a slot with several structure-built paths needs each item's $path
export const undecidedItem: DecidedCatch = { $path: 'clause.catch', name: 'e', statements: [{ statements: [{}] }] };

export const pathless: V.PathInput<Decides, 'clause.catch'> = { name: 'e', statements: [{ statements: [] }] };
export const pathed: V.PathInput<Decides, 'clause.catch'> = { $path: 'clause.catch', name: 'e', statements: [{ statements: [] }] };
// @ts-expect-error a path function's input names only its own path
export const otherPath: V.PathInput<Decides, 'clause.catch'> = { $path: 'statement.return' };

interface BlockNode {
	readonly $type: 1;
	readonly statements: () => readonly unknown[];
}

interface ReturnNode {
	readonly $type: 2;
	readonly value: () => unknown;
}

interface Parted extends V.GrammarMap {
	readonly features: V.PythonFeatures;
	readonly overrides: {
		readonly 'clause.catch': {
			readonly name: V.Read<Parted, 'identifier.simple'>;
			readonly statements: V.Read<Parted, 'statement.block'>;
		};
		readonly 'statement.block': { readonly statements: V.Read<Parted, 'statement.return'> | V.Read<Parted, 'statement.block'> };
	};
	readonly inputs: { readonly 'identifier.simple': string };
	readonly nodes: { readonly 'statement.block': BlockNode; readonly 'statement.return': ReturnNode };
	readonly narrowings: { readonly 'statement.block': { readonly statements: { readonly 'statement.block': never } } };
	readonly wrappers: {};
}

type PartedBlock = V.InputOf<V.Statement.Block<Parted>, Parted>;

declare const blockNode: BlockNode;
declare const returnNode: ReturnNode;

export const nestedStructure: PartedBlock = { $path: 'statement.block', statements: [{ $path: 'statement.block', statements: [] }] };
export const otherNode: PartedBlock = { $path: 'statement.block', statements: [returnNode] };
// @ts-expect-error a slot that takes a path as a structure only refuses a built node of it
export const nestedNode: PartedBlock = { $path: 'statement.block', statements: [blockNode] };
export const nodeElsewhere: V.InputOf<V.Clause.Catch<Parted>, Parted> = { $path: 'clause.catch', name: 'e', statements: [blockNode] };

type Lists = {
	readonly one: readonly [string, ...string[]];
	readonly two: readonly [string, string, ...string[]];
	readonly any: readonly string[];
	readonly maybe?: readonly [string, ...string[]];
};
type ArmLists = V.ArmInput<Lists, { readonly one: 'a'; readonly two: 'a'; readonly any: 'a'; readonly maybe: 'a' }>;

export type ArmListShapes = [
	Expect<Equal<ArmLists['one'], readonly ['a', ...'a'[]]>>,
	Expect<Equal<ArmLists['two'], readonly ['a', 'a', ...'a'[]]>>,
	Expect<Equal<ArmLists['any'], readonly 'a'[]>>,
	Expect<Equal<Admits<ArmLists['maybe'], readonly []>, false>>,
	Expect<Equal<Admits<ArmLists['maybe'], readonly ['a']>, true>>
];
