export class SortedMap {
	private readonly keys: Int32Array;
	private readonly values: Int32Array;

	constructor(source: ReadonlyMap<number, number>) {
		this.keys = Int32Array.from(source.keys()).sort();
		this.values = this.keys.map((key) => source.get(key)!);
	}

	get(key: number): number | undefined {
		let low = 0;
		let high = this.keys.length - 1;
		while (low <= high) {
			const middle = (low + high) >>> 1;
			const at = this.keys[middle]!;
			if (at === key) return this.values[middle];
			if (at < key) low = middle + 1;
			else high = middle - 1;
		}
		return undefined;
	}
}
