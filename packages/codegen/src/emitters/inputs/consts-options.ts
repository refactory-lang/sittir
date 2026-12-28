export interface BitflagMemberInput {
	readonly name: string;
	readonly shift: number;
}

export interface BitflagEnumInput {
	readonly name: string;
	readonly kind: string;
	readonly field: string;
	readonly none: boolean;
	readonly members: readonly BitflagMemberInput[];
}

export interface ConstsEmitInput {
	readonly innerKinds: readonly string[];
	readonly bitflags: readonly BitflagEnumInput[];
}

export type OptionArm =
	| { readonly form: 'kind'; readonly member: string }
	| { readonly form: 'nameless'; readonly id: number }
	| { readonly form: 'blank' }
	| { readonly form: 'delimiter'; readonly text: string };

export type HintAlias = 'WhitespaceKindId' | 'LayoutKindId';

export type HintLeaf = { readonly alias: HintAlias } | { readonly arms: readonly OptionArm[] };

export interface HintBody {
	readonly members: readonly HintMember[];
}

export interface HintMember {
	readonly key: string;
	readonly hint: HintBody | HintLeaf;
}

export interface LabelInput {
	readonly key: string;
	readonly body: HintBody;
}

export interface OptionsEmitInput {
	readonly labels: readonly LabelInput[];
	readonly indentChars: readonly string[];
	readonly newlineArms: readonly string[];
	readonly width: boolean;
}
