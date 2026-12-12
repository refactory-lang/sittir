export interface RebuildItem {
	readonly file: string;
	readonly index: number;
	readonly language: 'typescript' | 'rust';
	readonly source: string;
}

export type RebuiltItem = { readonly rendered: string } | { readonly refused: string };

export interface RebuildReport {
	readonly items: number;
	readonly equal: number;
	readonly refused: readonly { file: string; index: number; message: string }[];
	readonly differing: readonly { file: string; index: number; line: number; expected: string; actual: string }[];
}

function firstDifference(expected: string, actual: string): { line: number; expected: string; actual: string } {
	const want = expected.split('\n');
	const got = actual.split('\n');
	const length = Math.max(want.length, got.length);
	for (let i = 0; i < length; i++) {
		if (want[i] !== got[i]) return { line: i + 1, expected: want[i] ?? '', actual: got[i] ?? '' };
	}
	return { line: 0, expected: '', actual: '' };
}

function attempt(rebuild: (item: RebuildItem) => RebuiltItem, item: RebuildItem): RebuiltItem {
	try {
		return rebuild(item);
	} catch (error) {
		return { refused: error instanceof Error ? error.message : String(error) };
	}
}

export function gapsOf(items: readonly RebuildItem[], rebuild: (item: RebuildItem) => RebuiltItem): RebuildReport {
	let equal = 0;
	const refused: { file: string; index: number; message: string }[] = [];
	const differing: { file: string; index: number; line: number; expected: string; actual: string }[] = [];
	for (const item of items) {
		const built = attempt(rebuild, item);
		if ('refused' in built) {
			refused.push({ file: item.file, index: item.index, message: built.refused });
		} else if (built.rendered === item.source) {
			equal += 1;
		} else {
			differing.push({ file: item.file, index: item.index, ...firstDifference(item.source, built.rendered) });
		}
	}
	return { items: items.length, equal, refused, differing };
}
