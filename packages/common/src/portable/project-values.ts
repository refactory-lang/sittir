import { engineOf, isLive } from '../engine-scope.ts';
import { sourceTextOf } from '../node-data.ts';
import { slotItems } from '../query-holds.ts';
import { storedSlotRead } from '../stored-slot.ts';
import { treeOf } from '../tree-token.ts';
import { hasKind } from './classify.ts';

export { hasKind as isNode };

export class PresentKeyword {
	constructor(
		readonly text: string,
		readonly kind: number | undefined
	) {}
}

export const accessedValues = (node: object, accessor: string): readonly unknown[] => slotItems(node, accessor).filter((item) => item !== null);

export const storedValues = (node: object, accessor: string, storage: string): readonly unknown[] => {
	const value = storedSlotRead(node, accessor, storage);
	return (Array.isArray(value) ? value : value === undefined ? [] : [value]).filter((item) => item !== null);
};

export const keywordValues = (node: object, accessor: string, keyword: string, kind: number | undefined): readonly PresentKeyword[] =>
	slotItems(node, accessor).flatMap((item) => (item === true ? [new PresentKeyword(keyword, kind)] : []));

const rendered = new WeakMap<object, string>();

const renderedText = (node: { readonly $type: number }): string | undefined => {
	if (treeOf(node) !== undefined) return undefined;
	const engine = engineOf(node);
	if (engine === undefined || !isLive(engine)) return undefined;
	let text = rendered.get(node);
	if (text === undefined) {
		const output = engine.render(node);
		try {
			rendered.set(node, (text = output.toString()));
		} finally {
			output[Symbol.dispose]();
		}
	}
	return text;
};

export const valueText = (item: unknown, fixedText: (kind: number) => string | undefined): string | undefined => {
	if (item instanceof PresentKeyword) return item.text;
	if (typeof item === 'string') return item;
	if (typeof item === 'number') return fixedText(item);
	return hasKind(item) ? (sourceTextOf(item) ?? renderedText(item)) : undefined;
};

export const valueKinds = (item: unknown): readonly number[] =>
	item instanceof PresentKeyword ? (item.kind === undefined ? [] : [item.kind]) : typeof item === 'number' ? [item] : hasKind(item) ? [item.$type] : [];

export const delimitersOf = (item: unknown): readonly number[] => {
	const stamped = hasKind(item) ? (item as { readonly delimiter?: unknown }).delimiter : undefined;
	return typeof stamped === 'number' ? [stamped] : [];
};

export const anchoredValues = <T>(items: readonly T[], anchor: 'first' | 'last' | 'only' | undefined): readonly T[] =>
	anchor === undefined ? items : anchor === 'first' ? items.slice(0, 1) : anchor === 'last' ? items.slice(-1) : items.length === 1 ? items : [];
