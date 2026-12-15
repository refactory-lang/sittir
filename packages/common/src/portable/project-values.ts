import { engineOf, isLive } from '../engine-scope.ts';
import { slotItems } from '../query-holds.ts';
import { treeOfNode } from '../record-view.ts';
import { nodeText, sourceTextOf } from '../node-data.ts';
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

export const asList = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

export const oneOf = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value);

export const presentValue = (value: unknown): unknown => (value === null || (Array.isArray(value) && value.length === 0) ? undefined : value);

export const storedRead = (node: object, native: (this: object) => unknown, accessor: string, storage: string): unknown =>
	treeOfNode(node) === undefined ? storedSlotRead(node, accessor, storage) : native.call(node);

export const presentItems = (value: unknown): readonly unknown[] => asList(value).filter((item) => item !== null);

export const keywordItems = (value: unknown, keyword: string, kind: number | undefined): readonly PresentKeyword[] =>
	asList(value).flatMap((item) => (item === true ? [new PresentKeyword(keyword, kind)] : []));

const followed = (at: unknown, read: (node: unknown) => unknown): unknown => (Array.isArray(at) ? at.flatMap((each) => asList(read(each) ?? each)) : (read(at) ?? at));

export const opened = (item: unknown, first: unknown, ...reads: readonly ((node: unknown) => unknown)[]): unknown =>
	first === undefined || first === null ? item : reads.reduce(followed, first);

export const leafText = (item: unknown, kinds: readonly number[]): unknown => (hasKind(item) && kinds.includes(item.$type) ? (nodeText(item) ?? item) : item);

export const textsOf = (items: readonly unknown[], fixedText: (kind: number) => string | undefined): readonly string[] => items.flatMap((item) => valueText(item, fixedText) ?? []);

export const sameText = (a: readonly string[], b: readonly string[]): boolean => a.length === 1 && b.length === 1 && a[0] === b[0];

export const factAt = (index: number, spelled: (position: number) => readonly string[]): { readonly index: number; readonly spelling?: string } | undefined => {
	if (index < 0) return undefined;
	const texts = spelled(index);
	return texts.length === 1 ? { index, spelling: texts[0]! } : { index };
};

export const spelledToken = (item: unknown, kind: number, text: string): unknown => (item === kind || (hasKind(item) && item.$type === kind) ? text : item);
