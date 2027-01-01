import type { LeadMatch } from '@semmetree/model/effects';
import type { MergeEntry } from '../../dsl/primitives/merge.ts';

export type BindingsRuleInput =
	| { readonly form: 'field'; readonly name: string }
	| { readonly form: 'text'; readonly text: string }
	| { readonly form: 'member' }
	| { readonly form: 'blank' }
	| { readonly form: 'copy'; readonly kind: string; readonly edits?: BindingsRuleEditsInput }
	| { readonly form: 'alias'; readonly name: string; readonly content?: BindingsRuleInput }
	| { readonly form: 'choice'; readonly members: readonly BindingsRuleInput[] }
	| { readonly form: 'dynamic'; readonly precedence: number; readonly content: BindingsRuleInput }
	| { readonly form: 'widened'; readonly by: readonly BindingsRuleInput[] };

export type BindingsRuleEditsInput = readonly (readonly [path: string, edit: BindingsRuleInput])[];

export type BindingsEditInput =
	| BindingsRuleInput
	| { readonly form: 'function'; readonly member: boolean; readonly body: BindingsRuleInput }
	| ({ readonly form: 'merge' } & MergeEntry)
	| { readonly form: 'lead'; readonly item: string; readonly field: string; readonly admits: readonly LeadMatch[] };

export type BindingsEditSetInput = readonly (readonly [path: string, edit: BindingsEditInput])[];

export interface GrammarBindingsEmitInput {
	readonly command: string;
	readonly base: string;
	readonly hash: string;
	readonly renames: Readonly<Record<string, string>>;
	readonly edits: readonly (readonly [kind: string, sets: readonly BindingsEditSetInput[]])[];
}
