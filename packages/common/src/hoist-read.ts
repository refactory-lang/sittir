export type HoistedReader = (this: never) => unknown;

const EMPTY: readonly never[] = Object.freeze([]);

export function hoistThrough(value: unknown, read: HoistedReader): unknown {
	if (value === undefined || value === null) return value;
	if (Array.isArray(value)) return value.length === 0 ? EMPTY : Object.freeze(value.map((item) => hoistThrough(item, read)));
	return read.call(value as never);
}

export function hoistElements(elements: readonly unknown[]): readonly unknown[] {
	return elements.length === 0 ? EMPTY : Object.freeze([...elements]);
}

const reads = new WeakMap<object, unknown>();

export function hoistRead(first: unknown, through: HoistedReader, list: boolean): unknown {
	const held = typeof first === 'object' && first !== null;
	if (held && reads.has(first)) return reads.get(first);
	const read = hoistThrough(first, through);
	const result = list && first !== undefined && first !== null && (read === undefined || read === null) ? EMPTY : read;
	if (held) reads.set(first, result);
	return result;
}
