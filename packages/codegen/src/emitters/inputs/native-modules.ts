export interface RenderModEmitInput {
	readonly grammar: string;
}

export interface NativeCrateEmitInput {
	readonly name: string;
	readonly parserName: string;
	readonly displayName: string;
	readonly renderNodeAbi: number;
	readonly triviaType: string;
}
