import { entriesHolding, readableEntries, type PlanItems } from '@sittir/codegen/bindings';
import { hasKind } from '@sittir/common/portable';
import { accessedValues, valueText } from '@sittir/common/portable/utils';
import type { PortableReadTable } from '@sittir/model/portable-read-table';
import type { QuerySlots, SlotSubject } from '@sittir/types';

type Node = { readonly $type: number };

class Keyword {
	constructor(
		readonly text: string,
		readonly kind: number | undefined
	) {}
}

/** Reads a parsed node by a language's read table itself, one condition after the other: what the generated path functions are checked against. */
export function tableReader({ entries, fixedText }: PortableReadTable, querySlots: QuerySlots): (node: Node) => string | undefined {
	const itemsIn = (node: Node, { slots }: SlotSubject): readonly unknown[] => {
		const slot = querySlots[node.$type]?.find(([, number]) => number === slots[node.$type]);
		if (slot === undefined) return [];
		const [accessor, , keyword, , kind] = slot;
		const items = accessedValues(node, accessor).filter((item) => item !== null);
		return keyword === undefined ? items : items.filter((item) => item === true).map(() => new Keyword(keyword, kind));
	};
	const items: PlanItems<Node> = {
		isNode: hasKind,
		itemsIn,
		textOf: (item) => (item instanceof Keyword ? item.text : valueText(item, (kind) => fixedText[kind])),
		typeOf: (item) => (typeof item === 'number' ? [item] : item instanceof Keyword ? (item.kind === undefined ? [] : [item.kind]) : hasKind(item) ? [item.$type] : []),
		delimiterOf: (item) => {
			const { delimiter } = item as { readonly delimiter?: unknown };
			return typeof delimiter === 'number' ? [delimiter] : [];
		}
	};
	return (node) => entriesHolding(readableEntries(entries[node.$type] ?? []), node, items)[0]?.path;
}
