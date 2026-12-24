import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackageDir, readPortableTable } from '@sittir/codegen/grammars';
import type { GrammarName } from '@sittir/model/grammars';

const CEILING: Readonly<Record<string, Readonly<Record<string, number>>>> = {
	python: {},
	rust: { 'portable-emit-unplaced-arm': 4 },
	typescript: {},
	java: { 'portable-emit-unfit-slot': 70 },
	go: { 'portable-emit-unfit-slot': 95 }
};

interface Diagnostic {
	readonly code: string;
	readonly message: string;
}

const emitted = (grammar: string): readonly Diagnostic[] =>
	(JSON.parse(readFileSync(join(grammarPackageDir(grammar as GrammarName), '.sittir/grammar-diagnostics.json'), 'utf8')) as readonly Diagnostic[]).filter(
		({ code }) => code.startsWith('portable-emit-') || code === 'emit-pinned-gap'
	);

describe('portable emit ratchet', () => {
	it('covers every grammar with a portable build', () => {
		expect(Object.keys(CEILING).sort()).toEqual(allGrammars().filter((grammar) => readPortableTable(grammar) !== undefined).sort());
	});

	it.each(Object.entries(CEILING))('%s: what the generated portable modules leave out, by code, is at its ceiling', (grammar, ceiling) => {
		const rows = emitted(grammar);
		const counts: Record<string, number> = {};
		for (const { code } of rows) counts[code] = (counts[code] ?? 0) + 1;
		expect(counts, `a count that fell lowers its ceiling\n${rows.map(({ code, message }) => `${code} ${message}`).join('\n')}`).toEqual(ceiling);
	});
});
