import type { PortableReadTable } from '@semmetree/model/portable-read-table';
import { decidesKindId, entriesHolding, readableEntries } from '../../../bindings/read-entries.ts';
import type { PlanItems } from '@semmetree/model/plan-holds';

export function idPathOf({ entries, fixedText }: Pick<PortableReadTable, 'entries' | 'fixedText'>, kind: number): string | undefined {
	const items: PlanItems<never> = {
		isNode: (_item): _item is never => false,
		isChild: () => false,
		itemsIn: () => [],
		textOf: (item) => (item === kind ? fixedText[kind] : undefined),
		typeOf: (item) => (item === kind ? [kind] : []),
		delimiterOf: () => []
	};
	return entriesHolding(readableEntries(entries[kind] ?? []).filter(decidesKindId), kind, items)[0]?.path;
}

const idPathsOf = (read: Pick<PortableReadTable, 'entries' | 'fixedText'>): readonly { readonly kind: number; readonly path: string }[] =>
	Object.keys(read.entries).flatMap((key) => {
		const kind = Number(key);
		const path = idPathOf(read, kind);
		return path === undefined ? [] : [{ kind, path }];
	});

export interface WordType {
	readonly shared: boolean;
	readonly textToo: boolean;
}

export function wordTypesOf(read: Pick<PortableReadTable, 'entries' | 'fixedText' | 'modifiers'>): ReadonlyMap<string, WordType> {
	const words = wordPathsOf(read);
	const every = idPathsOf(read);
	return new Map(
		Object.values(words).map((path) => {
			const kinds = every.filter((other) => other.path === path);
			return [path, { shared: kinds.filter(({ kind }) => kind in words).length > 1, textToo: kinds.some(({ kind }) => !(kind in words)) }];
		})
	);
}

export function wordPathsOf(read: Pick<PortableReadTable, 'entries' | 'fixedText' | 'modifiers'>): Readonly<Record<number, string>> {
	const paths = idPathsOf(read);
	const names = new Set(paths.flatMap(({ kind, path }) => (read.fixedText[kind] === undefined ? [path] : [])));
	return Object.fromEntries(paths.flatMap(({ kind, path }) => (read.fixedText[kind] === undefined || names.has(path) || Object.keys(read.modifiers[kind] ?? {}).length > 0 ? [] : [[kind, path] as const])));
}
