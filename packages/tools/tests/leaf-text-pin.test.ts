// A leaf's `$text()` is its text, in both storages, for every grammar: a parsed
// leaf before, between and after non-ASCII text (so a leaf's bytes and its
// string offsets differ), and a built leaf holding ASCII or non-ASCII text, read
// once and again.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';

interface Case {
	readonly source: string;
	readonly kind: string;
	readonly parsed: readonly string[];
	readonly built: readonly string[];
}

const CASES: Record<string, Case> = {
	rust: { source: 'fn é() {} fn pöop() { let s = "日本🎉"; let poop = 1; }\n', kind: 'Identifier', parsed: ['é', 'pöop', 's', 'poop'], built: ['poop', 'pöop'] },
	typescript: { source: 'let é = "日本🎉"; let pöop = 1; let poop = 2;\n', kind: 'Identifier', parsed: ['é', 'pöop', 'poop'], built: ['poop', 'pöop'] },
	python: { source: 'é = "日本🎉"\npöop = 1\npoop = 2\n', kind: 'Identifier', parsed: ['é', 'pöop', 'poop'], built: ['poop', 'pöop'] },
	regex: { source: '日本🎉pöop', kind: 'PatternCharacter', parsed: ['日', '本', '🎉', 'p', 'ö', 'o', 'p'], built: ['p', 'ö'] },
	scm: { source: '"é" "日本🎉" "pöop" "poop"\n', kind: 'StringContentText', parsed: ['é', '日本🎉', 'pöop', 'poop'], built: ['poop', '日本🎉'] }
};

type Leaf = { $text(): string };
type Engine = {
	readonly kinds: Record<string, number>;
	readonly build: Record<string, (text: string) => Leaf>;
	parse(source: string): { $query(): { $descendants: { ofType(kind: number): Iterable<Leaf> } } };
};

const twice = (leaves: readonly Leaf[]): string[][] => [leaves.map((leaf) => leaf.$text()), leaves.map((leaf) => leaf.$text())];

describe.each(Object.entries(CASES))('%s', (grammar, { source, kind, parsed, built }) => {
	describe.each(['object', 'arena'] as const)('under %s storage', (nodeStorage) => {
		it("a parsed leaf's $text() is its text, around non-ASCII text", async () => {
			using made = await createEngine((await import(`../../${grammar}/src/index.ts`)).default, { nodeStorage });
			const engine = made as unknown as Engine;
			const leaves = Array.from(engine.parse(source).$query().$descendants.ofType(engine.kinds[kind]!));
			expect(twice(leaves)).toEqual([parsed, parsed]);
		});

		it("a built leaf's $text() is the text it was built from", async () => {
			using made = await createEngine((await import(`../../${grammar}/src/index.ts`)).default, { nodeStorage });
			const engine = made as unknown as Engine;
			const builder = engine.build[kind[0]!.toLowerCase() + kind.slice(1)]!;
			expect(twice(built.map((text) => builder(text)))).toEqual([built, built]);
		});
	});
});
