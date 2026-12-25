import type { RustArgumentInput } from './inputs/render-module.ts';

export const orderedKindIds = (ids: readonly number[]): readonly number[] => [...new Set(ids)].sort((a, b) => a - b);

type Items = readonly RustArgumentInput[];

export const rustArg = {
	path: (...segments: readonly string[]): RustArgumentInput => ({ tag: 'path', segments }),
	absolute: (...segments: readonly string[]): RustArgumentInput => ({ tag: 'path', segments, absolute: true }),
	number: (value: number): RustArgumentInput => ({ tag: 'number', value }),
	text: (text: string): RustArgumentInput => ({ tag: 'text', text }),
	kindIds: (ids: readonly number[]): RustArgumentInput => ({ tag: 'kindIds', ids: orderedKindIds(ids) }),
	list: (items: Items): RustArgumentInput => ({ tag: 'list', items }),
	tuple: (...items: Items): RustArgumentInput => ({ tag: 'tuple', items }),
	either: (items: Items): RustArgumentInput => (items.length === 1 ? items[0]! : { tag: 'either', items }),
	call: (name: string, ...args: Items): RustArgumentInput => ({ tag: 'call', name, args }),
	named: (name: string, value: RustArgumentInput): RustArgumentInput => ({ tag: 'named', name, value })
};
