export interface IdConstantInput {
	readonly name: string;
	readonly id: number;
}

export interface FieldIdsEmitInput {
	readonly grammar: string;
	readonly fields: readonly IdConstantInput[];
}
