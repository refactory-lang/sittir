export interface DraftKindSource {
	readonly kind: string;
	readonly build: string;
	readonly facts: readonly string[];
}

export class DraftKindTable {
	readonly #words = new Map<string, string>();
	readonly #entries = new Map<string, string>();
	readonly #leaves = new Map<string, string>();

	add({ kind, build, facts }: DraftKindSource): void {
		const key = kind.replace(/ as const$/, '');
		if (this.#entries.has(key)) throw new Error(`two builders stage ${key}, so its draft kind has no one builder`);
		this.#entries.set(key, `  [${key}]: { ${[`build: ${build}`, ...facts].join(', ')} },`);
	}

	leaf(kind: string, view: string): void {
		this.#leaves.set(kind.replace(/ as const$/, ''), view);
	}

	words(refused: string): string {
		const known = this.#words.get(refused);
		if (known !== undefined) return known;
		const name = `refusedWords${this.#words.size}`;
		this.#words.set(refused, name);
		return name;
	}

	lines(): string[] {
		return [
			...Array.from(this.#words, ([refused, name]) => `const ${name}: ReadonlyMap<string, string> = new Map(${refused});`),
			'',
			'export const draftKinds: DraftKinds = {',
			...this.#entries.values(),
			'};',
			'',
			'export const draftLeaves: DraftLeaves = {',
			...Array.from(this.#leaves, ([kind, view]) => `  [${kind}]: ${view},`),
			'};'
		];
	}
}
