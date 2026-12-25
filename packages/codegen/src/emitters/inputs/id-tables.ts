export interface IdConstantInput {
	readonly name: string;
	readonly id: number;
}

export interface FieldIdsEmitInput {
	readonly grammar: string;
	readonly fields: readonly IdConstantInput[];
}

export interface FoldedDisplayInput {
	readonly display: number;
	readonly grammarIds: readonly number[];
}

export interface KindNameInput {
	readonly id: number;
	readonly shown: string;
	readonly kind: string;
}

export interface SurfaceKindsInput {
	readonly lists: readonly number[];
	readonly wrappers: readonly number[];
	readonly units: readonly number[];
	readonly layout: readonly number[];
	readonly indent: number;
	readonly dedent: number;
	readonly inner: readonly number[];
	readonly namedExtras: boolean;
}

export interface KindIdsEmitInput {
	readonly grammar: string;
	readonly kinds: readonly IdConstantInput[];
	readonly errorConstant: string;
	readonly surface: SurfaceKindsInput;
	readonly roots: readonly number[];
	readonly claimed: readonly number[];
	readonly folded: readonly FoldedDisplayInput[];
	readonly names: readonly KindNameInput[];
}
