import type { NodeRsItem } from '../inputs/render-module.ts';
import type { RustRenderModuleParts } from '../render-module.ts';

type ItemOf<K extends NodeRsItem['kind']> = Extract<NodeRsItem, { readonly kind: K }>;
type Parts = Pick<RustRenderModuleParts, 'nodeInput'>;

export function functionOf<K extends 'render' | 'renderLeaf' | 'renderFixed' | 'prepareFunction'>({ nodeInput }: Parts, kind: K, name: string): ItemOf<K> {
	const found = nodeInput.items.find((item): item is ItemOf<K> => item.kind === kind && 'name' in item && item.name === name);
	if (found === undefined) throw new Error(`node.rs has no ${kind} function '${name}'`);
	return found;
}

export function listViewOf(parts: Parts, name: string) {
	const lists = functionOf(parts, 'render', name).views.flatMap((view) => (view.tag === 'list' ? [view] : []));
	if (lists.length !== 1) throw new Error(`'${name}' reads ${lists.length} lists`);
	return lists[0]!;
}
