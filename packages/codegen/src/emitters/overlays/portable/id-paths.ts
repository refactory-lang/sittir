import { decidesKindId, readableEntries } from '@sittir/common/engine';
import { entriesHolding, type PlanItems } from '@sittir/common/portable/utils';
import type { PortableTable } from '@sittir/types';

export function idPathOf({ entries, fixedText }: PortableTable, kind: number): string | undefined {
	const items: PlanItems<never> = {
		isNode: (_item): _item is never => false,
		itemsIn: () => [],
		textOf: (item) => (item === kind ? fixedText[kind] : undefined),
		typeOf: (item) => (item === kind ? [kind] : []),
		delimiterOf: () => []
	};
	return entriesHolding(readableEntries(entries[kind] ?? []).filter(decidesKindId), kind, items)[0]?.path;
}
