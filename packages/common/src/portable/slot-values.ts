import { engineOf, isLive } from '../engine-scope.ts';
import type { StepAnchor } from '@sittir/types';
import { sourceTextOf } from '../node-data.ts';
import { treeOf } from '../tree-token.ts';

export interface ReadNode {
	readonly $type: number;
	readonly [accessor: string]: any;
}

export const hasKind = (value: unknown): value is { readonly $type: number } => typeof value === 'object' && value !== null && typeof (value as { readonly $type?: unknown }).$type === 'number';

export const isNode = hasKind as (value: unknown) => value is ReadNode;

export class PresentKeyword {
	constructor(
		readonly text: string,
		readonly kind: number | undefined
	) {}
}

export class Carrying {
	constructor(
		readonly element: { readonly $type: number },
		readonly modifiers: readonly string[]
	) {}
}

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

export const NO_KIND = -1;

export const valueKind = (item: unknown): number =>
	item instanceof PresentKeyword ? (item.kind ?? NO_KIND) : item instanceof Carrying ? item.element.$type : typeof item === 'number' ? item : hasKind(item) ? item.$type : NO_KIND;

export const delimitersOf = (item: unknown): readonly number[] => {
	const stamped = hasKind(item) ? (item as { readonly delimiter?: unknown }).delimiter : undefined;
	return typeof stamped === 'number' ? [stamped] : [];
};

export function anchoredValues<T>(items: readonly T[], anchor: StepAnchor | undefined): readonly T[];
export function anchoredValues<T>(items: T, anchor: StepAnchor | undefined): T;
export function anchoredValues(items: unknown, anchor: StepAnchor | undefined): unknown {
	return !Array.isArray(items) || anchor === undefined ? items : anchor === 'first' ? items.slice(0, 1) : anchor === 'last' ? items.slice(-1) : anchor === 'rest' ? items.slice(1) : items.length === 1 ? items : [];
}

export const asList = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

export const presentItems = (value: unknown): readonly unknown[] => asList(value).filter((item) => item !== null);

export const keywordsRead = (value: unknown): number => (value === true ? 1 : typeof value === 'number' ? value : 0);

export const keywordItems = (value: unknown, keyword: string, kind: number | undefined): readonly PresentKeyword[] =>
	asList(value).flatMap((item) => Array.from({ length: keywordsRead(item) }, () => new PresentKeyword(keyword, kind)));
