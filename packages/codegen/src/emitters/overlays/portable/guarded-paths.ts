import type { PortableReadTable } from '@sittir/model/portable-read-table';
import type { PortableBuildTable } from '@sittir/model/portable-table';
import { portableRowHasFacts, readableEntries } from '../../../bindings/read-entries.ts';
import type { GuardedKind, GuardedPath, PortableIsEmitInput } from '../../inputs/portable-is.ts';
import { idPathOf } from './id-paths.ts';
import { composedReads, type Reads } from './namespaces.ts';

const readsOf = (table: PortableReadTable, kind: number): readonly (string | null)[] => {
	const readable = readableEntries(table.entries[kind] ?? []);
	return [...new Set([...readable.map(({ path }) => path), ...(readable.some(({ test }) => test.length === 0) ? [] : [null])])];
};

export type ClaimedText = readonly [text: string, path: string];

export const claimedTextsOf = ({ paths }: Pick<PortableBuildTable, 'paths'>): readonly ClaimedText[] =>
	Object.entries(paths).flatMap(([path, { arms }]) => arms.flatMap(({ text }) => (text === undefined ? [] : [[text, path] as const])));

export const textsClaimedAt = (claimed: readonly ClaimedText[], path: string, targets: readonly string[] | undefined): readonly string[] =>
	[...new Set(claimed.flatMap(([text, read]) => (portableRowHasFacts(path, targets, read) ? [text] : [])))].sort();

export function guardedPathsOf(table: PortableReadTable, claimed: readonly ClaimedText[]): readonly GuardedPath[] {
	const tests = new Map<string, string>();
	const testOf = (kinds: readonly number[], tested: readonly GuardedKind[]): string => {
		const key = JSON.stringify([kinds, tested]);
		return tests.get(key) ?? tests.set(key, `reads${tests.size}`).get(key)!;
	};
	const beneath = Map.groupBy(
		Object.entries(table.paths).map(([path, { reads }]): Reads => ({ path, reads })),
		({ path }) => path.slice(0, path.lastIndexOf('.') + 1).replace(/\.$/, '')
	);
	return Object.entries(table.paths).map(([path, { ids, reads, namespace, targets }]) => {
		const kinds: number[] = [];
		const tested: GuardedKind[] = [];
		for (const kind of ids) {
			const holds: string[] = [];
			const fails: (string | null)[] = [];
			for (const read of readsOf(table, kind)) if (read !== null && portableRowHasFacts(path, targets, read)) holds.push(read);
				else fails.push(read);
			if (fails.length === 0 && holds.length > 0) kinds.push(kind);
			else if (holds.length > 0) tested.push({ kind, byId: portableRowHasFacts(path, targets, idPathOf(table, kind)), holds, fails });
		}
		const texts = textsClaimedAt(claimed, path, targets);
		const structure = composedReads({ path, reads }, beneath.get(path) ?? []);
		return { path, namespace: namespace === true, ...(structure === undefined ? {} : { structure }), kinds, tested, ...(tested.length === 0 ? {} : { test: testOf(kinds, tested) }), ...(texts.length === 0 ? {} : { texts }) };
	});
}

export function textKindsOf({ fixedText, literals }: PortableReadTable): PortableIsEmitInput['texts'] {
	const byText = Map.groupBy(
		Object.entries(fixedText).filter(([kind]) => !literals.includes(Number(kind))),
		([, text]) => text
	);
	return [...byText].map(([text, held]) => [text, held.map(([kind]) => Number(kind))] as const).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}
