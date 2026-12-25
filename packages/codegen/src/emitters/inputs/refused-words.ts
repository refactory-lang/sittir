import type { RefusedWords } from '@sittir/model/portable-table';

export interface RefusedWordsEmitInput {
	readonly lists: readonly RefusedWords[];
}
