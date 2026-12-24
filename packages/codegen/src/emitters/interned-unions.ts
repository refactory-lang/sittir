export class InternedUnions<T> {
	readonly #unions = new Map<string, readonly [name: string, union: T]>();

	constructor(
		readonly prefix: string,
		readonly print: (union: T) => string
	) {}

	nameOf(union: T): string {
		const text = this.print(union);
		const known = this.#unions.get(text) ?? ([`${this.prefix}${this.#unions.size}`, union] as const);
		this.#unions.set(text, known);
		return known[0];
	}

	aliases(): readonly (readonly [name: string, union: T])[] {
		return [...this.#unions.values()];
	}
}
