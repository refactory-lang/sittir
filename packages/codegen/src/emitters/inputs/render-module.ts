import type { RecordPlace } from '../record-layout.ts';

export interface RenderHashEmitInput {
	readonly grammar: string;
	readonly renderDir: string;
	readonly hash: string;
}

export interface RecordsEmitInput {
	readonly grammar: string;
	readonly renderDir: string;
	readonly headerWords: number;
	readonly records: readonly { readonly name: string; readonly words: number; readonly places: readonly RecordPlace[] }[];
}
