import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { EMPTY_CONFLICT_RESOLUTIONS } from '../conflict-resolutions.ts';
import { type ConflictResolutionsFile } from '@semmetree/model/conflict-resolutions';
import { evaluateSemmetreeGrammar } from '../../__tests__/helpers/semmetree-grammar.ts';

const require = createRequire(import.meta.url);

const entriesFor = (sets: string[][]): ConflictResolutionsFile['resolutions'] =>
	sets.map((symbols) => ({
		resolution: { kind: 'AddConflict', symbols },
		step: 'default',
		sourceChains: symbols.map((name) => [name]),
		conflict: { symbolSequence: [], lookahead: '', interpretations: symbols }
	}));

function resolutionsFor(...sets: string[][]): ConflictResolutionsFile {
	return { ...EMPTY_CONFLICT_RESOLUTIONS, grammarHash: 'fixture', resolutions: entriesFor(sets) };
}

describe('the evaluated grammar carries exactly the imported resolutions', () => {
	const go = require.resolve('tree-sitter-go/grammar.js');

	it("drops upstream's declared conflicts when no resolution names them", async () => {
		const raw = await evaluateSemmetreeGrammar(go, 'go');
		expect(raw.conflicts).toEqual([]);
	});

	it('carries the resolution sets the grammar imports', async () => {
		const raw = await evaluateSemmetreeGrammar(go, 'go', '', resolutionsFor(['call_expression', 'binary_expression']));
		expect(raw.conflicts).toEqual([['call_expression', 'binary_expression']]);
	});
});
