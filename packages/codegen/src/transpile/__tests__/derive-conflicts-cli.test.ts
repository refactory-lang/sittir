import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SectionDraft } from '../../dsl/conflict-resolutions.ts';
import type { DerivedResolution } from '@semmetree/model/conflict-resolutions';
import { parseGenerateOutcome, type GenerateOutcome } from '../conflict-summary.ts';
import { deriveConflictResolutions, pruneUnnecessary, reuseOrDeriveConflictResolutions } from '../derive-conflicts.ts';
import { runTreeSitterCliCapturing } from '../tree-sitter-cli.ts';

const GRAMMAR = `module.exports = grammar({
	name: 'fixture',
	conflicts: ($) => require('./conflicts.json').map((set) => set.map((name) => $[name])),
	rules: {
		source: ($) => repeat($._expr),
		_expr: ($) => choice($.binary, $.num),
		binary: ($) => seq($._expr, '+', $._expr),
		num: () => /\\d+/
	}
});
`;

const STATE_GRAMMAR = `module.exports = grammar({
	name: 'fixture',
	conflicts: ($) => require('./conflicts.json').map((set) => set.map((name) => $[name])),
	rules: {
		source: ($) => choice(seq($.a, 'p'), seq($.b, 'p'), seq($.a, 'q'), seq($.b, 'q'), seq($.c, 'q'), seq($.a, 'r'), seq($.b, 'r'), seq($.c, 'r')),
		a: () => 'x',
		b: () => 'x',
		c: () => 'x'
	}
});
`;

describe('deriving conflicts against the tree-sitter CLI', () => {
	let dir: string;
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'semmetree-conflict-fixture-'));
		writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'tree-sitter-fixture', type: 'commonjs' }));
		writeFileSync(join(dir, 'grammar.js'), GRAMMAR);
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	it('converges on an ambiguous binary rule by declaring its conflict', async () => {
		const result = await deriveConflictResolutions({
			ruleCount: 4,
			upstream: { upstreamConflicts: [], sourceEdges: {}, baseNames: {} },
			inherited: [],
			generate: async ({ resolutions }) => {
				writeFileSync(join(dir, 'conflicts.json'), JSON.stringify(resolutions.map((entry) => entry.resolution.symbols)));
				const run = runTreeSitterCliCapturing(['generate', '--json-summary'], dir);
				return parseGenerateOutcome(run.status, run.stderr);
			}
		});
		expect(result).toMatchObject({ kind: 'converged', iterations: 2 });
		expect(result.resolutions.map((entry) => [entry.step, entry.resolution.symbols])).toEqual([['default', ['binary']]]);
	});

	it('records the conflict as upstream-declared when upstream listed the same set', async () => {
		const result = await deriveConflictResolutions({
			ruleCount: 4,
			upstream: { upstreamConflicts: [['binary']], sourceEdges: {}, baseNames: {} },
			inherited: [],
			generate: async ({ resolutions }) => {
				writeFileSync(join(dir, 'conflicts.json'), JSON.stringify(resolutions.map((entry) => entry.resolution.symbols)));
				const run = runTreeSitterCliCapturing(['generate', '--json-summary'], dir);
				return parseGenerateOutcome(run.status, run.stderr);
			}
		});
		expect(result.resolutions.map((entry) => entry.step)).toEqual(['upstream-declared']);
	});

	it('reports a saved set naming an undefined rule as stale, with the CLI error', async () => {
		const bogus: DerivedResolution = {
			resolution: { kind: 'AddConflict', symbols: ['bogus'] },
			step: 'default',
			sourceChains: [['bogus']],
			conflict: { symbolSequence: [], lookahead: '', interpretations: ['bogus'] }
		};
		const generate = async ({ resolutions }: SectionDraft): Promise<GenerateOutcome> => {
			writeFileSync(join(dir, 'conflicts.json'), JSON.stringify(resolutions.map((entry) => entry.resolution.symbols)));
			const run = runTreeSitterCliCapturing(['generate', '--json-summary'], dir);
			return parseGenerateOutcome(run.status, run.stderr);
		};
		const result = await reuseOrDeriveConflictResolutions({
			saved: { grammarHash: 'h', resolutions: [bogus] },
			grammarHash: 'h',
			ruleCount: 4,
			upstream: { upstreamConflicts: [], sourceEdges: {}, baseNames: {} },
			inherited: [],
			generate,
			generateSaved: () => generate({ resolutions: [bogus], withdrawn: [] })
		});
		expect(result).toMatchObject({ kind: 'stale', outcome: { kind: 'error' } });
	});

	describe('over one state whose lookaheads need different sets', () => {
		const generateIn = (dir: string) => async ({ resolutions }: SectionDraft): Promise<GenerateOutcome> => {
			writeFileSync(join(dir, 'conflicts.json'), JSON.stringify(resolutions.map((entry) => entry.resolution.symbols)));
			const run = runTreeSitterCliCapturing(['generate', '--json-summary'], dir);
			return parseGenerateOutcome(run.status, run.stderr);
		};
		const derived = (symbols: readonly string[]): DerivedResolution => ({
			resolution: { kind: 'AddConflict', symbols },
			step: 'default',
			sourceChains: symbols.map((name) => [name]),
			conflict: { symbolSequence: [], lookahead: '', interpretations: symbols }
		});
		const input = (dir: string) => ({
			ruleCount: 8,
			upstream: { upstreamConflicts: [], sourceEdges: {}, baseNames: {} },
			inherited: [],
			generate: generateIn(dir)
		});

		beforeEach(() => writeFileSync(join(dir, 'grammar.js'), STATE_GRAMMAR));

		it('derives the narrower set and then the wider one, and the prune keeps both', async () => {
			const result = await deriveConflictResolutions(input(dir));
			expect(result).toMatchObject({ kind: 'converged', iterations: 3 });
			expect(result.resolutions.map((entry) => entry.resolution.symbols)).toEqual([['a', 'b'], ['a', 'b', 'c']]);
		});

		it('drops a set the CLI reports as unnecessary and keeps the two it needs', async () => {
			const seeded = [derived(['a', 'b']), derived(['a', 'b', 'c']), derived(['a', 'c'])];
			const run = await generateIn(dir)({ resolutions: seeded, withdrawn: [] });
			expect(run).toEqual({ kind: 'clean', unnecessary: [['a', 'c']] });
			const result = await pruneUnnecessary(
				input(dir),
				{ kind: 'converged', resolutions: seeded, withdrawn: [], iterations: 4 },
				run.kind === 'clean' ? run.unnecessary : []
			);
			expect(result).toMatchObject({ kind: 'converged', iterations: 5 });
			expect(result.resolutions.map((entry) => entry.resolution.symbols)).toEqual([['a', 'b'], ['a', 'b', 'c']]);
		});

		it('fails when the set it drops was needed, since the CLI reports the conflict again', async () => {
			const result = await pruneUnnecessary(
				input(dir),
				{ kind: 'converged', resolutions: [derived(['a', 'b']), derived(['a', 'b', 'c'])], withdrawn: [], iterations: 3 },
				[['a', 'b']]
			);
			expect(result).toMatchObject({ kind: 'unresolvable', reason: 'dropped-set-returned' });
		});
	});
});
