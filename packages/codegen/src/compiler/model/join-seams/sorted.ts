function indexIn(keys: Int32Array, key: number, from = 0, to = keys.length): number {
	let low = from;
	let high = to - 1;
	while (low <= high) {
		const middle = (low + high) >>> 1;
		const at = keys[middle]!;
		if (at === key) return middle;
		if (at < key) low = middle + 1;
		else high = middle - 1;
	}
	return -1;
}

export class SortedSet implements Iterable<number> {
	private readonly values: Int32Array;

	constructor(source: Iterable<number>) {
		this.values = Int32Array.from(source).sort();
	}

	has(value: number): boolean {
		return indexIn(this.values, value) !== -1;
	}

	[Symbol.iterator](): Iterator<number> {
		return this.values.values();
	}
}

export class SortedRows {
	private readonly starts = new Map<number, number>();
	private readonly ends = new Map<number, number>();
	private readonly keys: Int32Array;
	private readonly values: Int32Array;

	constructor(source: ReadonlyMap<number, ReadonlyMap<number, number>>) {
		let size = 0;
		for (const row of source.values()) size += row.size;
		this.keys = new Int32Array(size);
		this.values = new Int32Array(size);
		let at = 0;
		for (const [name, row] of source) {
			this.starts.set(name, at);
			for (const key of Int32Array.from(row.keys()).sort()) {
				this.keys[at] = key;
				this.values[at++] = row.get(key)!;
			}
			this.ends.set(name, at);
		}
	}

	get(row: number, key: number): number | undefined {
		const start = this.starts.get(row);
		if (start === undefined) return undefined;
		const at = indexIn(this.keys, key, start, this.ends.get(row)!);
		return at === -1 ? undefined : this.values[at];
	}
}

export class SortedMap {
	private readonly keys: Int32Array;
	private readonly values: Int32Array;

	constructor(source: ReadonlyMap<number, number>) {
		this.keys = Int32Array.from(source.keys()).sort();
		this.values = this.keys.map((key) => source.get(key)!);
	}

	get(key: number): number | undefined {
		const at = indexIn(this.keys, key);
		return at === -1 ? undefined : this.values[at];
	}
}
