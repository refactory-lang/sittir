// The texts a tree in arena storage reads: the pool entry each span and leaf
// slice under a node names, and how many name it.
import { recordWordsOf } from '../src/built-arena.ts';
import { arenaRefOf } from '../src/built-ref.ts';
import { decodeCell, decodeListCell, decodeSideRows, decodeSideSpan, sideUnderRows, wordOf } from '../src/record-cell.ts';

export const addressOf = (node: object): number => arenaRefOf(node)!.at!;

/** The entry the record at `at` names its own bytes in; `undefined` for one that names none. */
export function entryOf(node: object, at = addressOf(node)): number | undefined {
	const records = recordWordsOf(arenaRefOf(node)!.arena);
	const { format } = records;
	const side = sideUnderRows(records, records.words(at, 2)[wordOf(at, format) + 1]!);
	return side === 0 ? undefined : decodeSideSpan(records.words(side, 1), wordOf(side, format), format)?.entry;
}

export function textEntriesOf(node: object): Map<number, number> {
	const { arena } = arenaRefOf(node)!;
	const records = recordWordsOf(arena);
	const { format } = records;
	const entries = new Map<number, number>();
	const count = (entry: number | undefined): void => void (entry !== undefined && entries.set(entry, (entries.get(entry) ?? 0) + 1));
	const itemsOf = (cell: number): readonly number[] => {
		const { run, len } = decodeListCell(records, cell);
		return len === 0 ? [] : Array.from(records.words(run, len).subarray(wordOf(run, format), wordOf(run, format) + len));
	};
	const left = [addressOf(node)];
	for (let at = left.pop(); at !== undefined; at = left.pop()) {
		count(entryOf(node, at));
		const kind = arena.kindAt(at);
		const words = records.words(at, 2);
		const start = wordOf(at, format);
		const cells = (arena.writtenPlaces(kind) ?? []).flatMap(([word, list]) => (typeof word === 'number' && typeof list === 'boolean' ? (list ? itemsOf(words[start + word]!) : [words[start + word]!]) : []));
		const rows = words[start + 1] === 0 ? undefined : decodeSideRows(records, words[start + 1]!);
		if (rows !== undefined) for (const row of [rows.leading, rows.trailing, rows.inner, ...rows.sites.map(([, cell]) => cell)]) if (row !== undefined && row !== 0) cells.push(...itemsOf(row));
		for (const cell of cells) {
			const held = decodeCell(records, cell);
			if (held.form === 'child') left.push(held.at);
			else if (held.form === 'leaf' || held.form === 'text') {
				const { entry, length } = arena.textRefFields(held.text);
				if (length !== undefined) count(entry);
			}
		}
	}
	return entries;
}

export const turn = (): Promise<void> => new Promise((done) => void setImmediate(done));
