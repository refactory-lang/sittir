export type Json = string | number | boolean | null | readonly Json[] | { readonly [key: string]: Json };

export interface GrammarShapeEmitInput {
	readonly constName: string;
	readonly typeName: string;
	readonly shape: { readonly name: string; readonly rules: { readonly [rule: string]: Json }; readonly supertypes: readonly string[] };
}
