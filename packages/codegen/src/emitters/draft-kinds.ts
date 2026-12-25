import type { InnerSideCtx } from '../compiler/model/trivia.ts';
import { triviaPositionsOf } from './node-members.ts';
import type { ViewedKinds } from './viewed-kinds.ts';

export interface DraftKindSource {
	readonly kind: string;
	readonly build: string;
	readonly facts: readonly string[];
}

export class DraftKindTable {
	readonly #words = new Map<string, string>();
	readonly #entries = new Map<string, string>();

	add({ kind, build, facts }: DraftKindSource): void {
		const key = kind.replace(/ as const$/, '');
		if (this.#entries.has(key)) throw new Error(`two builders stage ${key}, so its draft kind has no one builder`);
		this.#entries.set(key, `  [${key}]: { ${[`build: ${build}`, ...facts].join(', ')} },`);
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
			'};'
		];
	}
}

export function triviaInteriorLines({ nodes, leaves }: ViewedKinds, ctx: InnerSideCtx): string[] {
	const interior = [...nodes.filter(({ node }) => triviaPositionsOf(node.kind, ctx) === undefined), ...leaves.filter((leaf) => leaf.interior)].map(({ entry }) => entry);
	if (interior.length === 0) return ['export function triviaInterior(_kind: number): boolean {', '  return false;', '}'];
	return [
		'export function triviaInterior(kind: number): boolean {',
		'  switch (kind) {',
		...interior.map(({ id, member }) => `    case ${id} /* ${member} */:`),
		'      return true;',
		'  }',
		'  return false;',
		'}'
	];
}
