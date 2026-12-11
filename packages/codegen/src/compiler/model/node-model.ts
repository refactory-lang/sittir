import { parsesUnderOwnName } from '../../dsl/symbol-table.ts';
import { compareOrdinal } from '../../util/ordinal.ts';
import type { DisplayUnionMember } from '../types.ts';
import type { KindEntryLike } from '../../dsl/symbol-table.ts';

export function shownAsOf(
	displayUnions: Readonly<Record<string, readonly DisplayUnionMember[]>>,
	fieldAliasMap: Readonly<Record<string, Readonly<Record<string, string>>>>,
	kindEntries: readonly KindEntryLike[]
): ReadonlyMap<string, readonly string[]> {
	const shown = new Map<string, Set<string>>();
	const show = (storage: string, display: string): void => {
		if (storage === display || parsesUnderOwnName(storage, kindEntries)) return;
		(shown.get(storage) ?? shown.set(storage, new Set()).get(storage)!).add(display);
	};
	for (const [display, members] of Object.entries(displayUnions))
		for (const member of members) if (!member.literal) show(member.storage, display);
	for (const aliases of Object.values(fieldAliasMap))
		for (const [display, storage] of Object.entries(aliases))
			if (!Object.hasOwn(displayUnions, display)) show(storage, display);
	return new Map([...shown].map(([storage, displays]) => [storage, [...displays].sort(compareOrdinal)]));
}
