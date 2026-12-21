export type KindRefInput = { readonly member: string } | { readonly id: number };

export type DiscriminantInput =
	| { readonly form: 'number' }
	| { readonly form: 'kinds'; readonly refs: readonly KindRefInput[] }
	| { readonly form: 'members'; readonly key: KindRefInput };

export type PredicateInput =
	| { readonly form: 'kind'; readonly discriminant: DiscriminantInput }
	| { readonly form: 'narrow'; readonly discriminant: DiscriminantInput }
	| { readonly form: 'seated'; readonly refs: readonly KindRefInput[] };

export type GuardMemberTypeInput =
	| { readonly form: 'method'; readonly name: string; readonly predicate: PredicateInput }
	| { readonly form: 'object'; readonly name: string; readonly predicate: PredicateInput; readonly members: readonly GuardMemberTypeInput[] }
	| { readonly form: 'nested'; readonly name: string; readonly guardKey: string };

export type GuardEntryInput =
	| { readonly form: 'method'; readonly key: string; readonly predicate: PredicateInput }
	| { readonly form: 'object'; readonly key: string; readonly predicate: PredicateInput; readonly members: readonly GuardMemberTypeInput[] };

export type GuardValueInput =
	| { readonly form: 'name'; readonly name: string }
	| { readonly form: 'kind'; readonly test: 'g' | 'mg'; readonly ref: KindRefInput }
	| { readonly form: 'id'; readonly id: number }
	| { readonly form: 'set'; readonly set: string }
	| { readonly form: 'empty' }
	| { readonly form: 'tree'; readonly base: GuardValueInput; readonly members: readonly GuardValueMemberInput[] }
	| { readonly form: 'seat'; readonly host: string; readonly seat: string; readonly child: GuardValueInput; readonly hoisted: boolean; readonly stored?: string };

export interface GuardValueMemberInput {
	readonly name: string;
	readonly value: GuardValueInput;
}

export interface GuardConstInput {
	readonly name: string;
	readonly value: GuardValueInput;
}

export interface MemberRowInput {
	readonly key: KindRefInput;
	readonly members: readonly KindRefInput[];
	readonly set: { readonly form: 'name'; readonly name: string } | { readonly form: 'ids'; readonly ids: readonly number[] };
}

export interface IdSetInput {
	readonly name: string;
	readonly ids: readonly number[];
}

export interface GuardTableEntryInput {
	readonly key: string;
	readonly value: GuardValueInput;
}

export interface IsEmitInput {
	readonly narrowImport: boolean;
	readonly seats: boolean;
	readonly memberRows: readonly MemberRowInput[];
	readonly structural: readonly GuardEntryInput[];
	readonly others: readonly GuardEntryInput[];
	readonly idSets: readonly IdSetInput[];
	readonly varied: boolean;
	readonly kindConsts: readonly GuardConstInput[];
	readonly formConsts: readonly GuardConstInput[];
	readonly supertypeConsts: readonly GuardConstInput[];
	readonly structuralTable: readonly GuardTableEntryInput[];
	readonly otherTable: readonly GuardTableEntryInput[];
}
