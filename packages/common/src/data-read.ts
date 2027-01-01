import type { NodeCoordinate } from '@semmetree/types';
import { isCoordinate } from './read.ts';
import { holdTreeOn, TREE, treeTokenOf, type TreeToken } from './tree-token.ts';

export const DATA_READ: unique symbol = Symbol('semmetree.dataRead');

interface DataRead {
	readonly owner: object;
	readonly data: object;
}

type Members = Readonly<Record<string, unknown>>;

export function keepDataRead(position: object, data: object): void {
	(position as { [DATA_READ]?: DataRead })[DATA_READ] = { owner: position, data };
}

export function dataReadAt(position: NodeCoordinate): object | undefined {
	const read = (position as { readonly [DATA_READ]?: DataRead })[DATA_READ];
	if (read === undefined || read.owner === position) return read?.data;
	const data = copyUnder(read.data as Members, treeTokenOf(position));
	keepDataRead(position, data);
	return data;
}

function copyUnder(data: Members, token: TreeToken | undefined): Members {
	const copy: Record<string, unknown> = { ...data };
	if (token !== undefined && TREE in copy) holdTreeOn(copy, token);
	if (isCoordinate(data)) return copy;
	for (const key in copy) copy[key] = Array.isArray(copy[key]) ? copy[key].map((item) => valueUnder(item, token)) : valueUnder(copy[key], token);
	return copy;
}

function valueUnder(value: unknown, token: TreeToken | undefined): unknown {
	return typeof value === 'object' && value !== null ? copyUnder(value as Members, token) : value;
}
