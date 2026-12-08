import { type ProcessRow, processTable, within } from '../../src/profile/hold-peers.ts';

export function fixtureTable(root: number): () => ProcessRow[] {
	return () => {
		const rows = processTable();
		return [...within(rows, root), ...rows.filter((row) => row.pid === process.pid)];
	};
}
