import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { referenceMarkdown, referenceSummary, summarizeReference } from '../src/profile/reference-summary.ts';

const BYTES = 2_000_000;
const TOOLS = ['object', 'arena', 'deep-read', 'oxfmt', 'oxlint', 'ts-walk'] as const;

interface Copy {
	readonly rounds: number;
	readonly arenaMs?: number;
	readonly arenaRendered?: string;
	readonly tsWalkNodes?: number;
}

const common = { cpu: 'test cpu', corpus: 'ts', commit: 'c'.repeat(40), files: 2, bytes: BYTES, node: 'v26' };

function resultOf(tool: (typeof TOOLS)[number], copy: Copy): object {
	if (tool === 'object' || tool === 'arena')
		return {
			...common,
			tool: 'sittir',
			nodeStorage: tool,
			buildProfile: 'release',
			signature: { rendered: tool === 'arena' ? (copy.arenaRendered ?? 'r') : 'r', edits: 'e', entries: 2 },
			rendersDifferingFromSource: 0,
			samples: [0, 1, 2].map(() => {
				const ms = tool === 'arena' ? (copy.arenaMs ?? 20) : 10;
				return { parseMs: ms, renderMs: ms, editMs: ms, wholeReadMs: ms, treeReleaseMs: 1 };
			}),
			peakRssMB: 100
		};
	if (tool === 'deep-read')
		return { ...common, tool, buildProfile: 'release', signature: { roots: 'x', entries: 2, visibleNodes: 1000, readBytes: 50_000, chunks: 1 }, samples: [{ wholeReadMs: 5, releaseMs: 1 }], peakRssMB: 80 };
	if (tool === 'oxfmt') return { ...common, tool, version: '0.9.0', signature: { formatted: 'f', entries: 2 }, samples: [{ formatMs: 20 }], peakRssMB: 90 };
	if (tool === 'oxlint')
		return {
			...common,
			tool,
			version: '1.2.0',
			signature: { files: 2, rules: 100, warnings: 0, errors: 0, exit: 0 },
			samples: [{ lintMs: 60, startupMs: 10, reportedMs: 40, peakRssMB: 70, startupPeakRssMB: 30 }]
		};
	return { ...common, tool, version: '0.25.0', visibleNodes: copy.tsWalkNodes ?? 1000, signature: { visibleNodes: copy.tsWalkNodes ?? 1000 }, samples: [{ parseMs: 4, walkMs: 2, dropMs: 1 }] };
}

function writeCopy(copy: Copy): string {
	const dir = mkdtempSync(join(tmpdir(), 'reference-copy-'));
	const runs = join(dir, 'runs');
	mkdirSync(runs);
	writeFileSync(join(dir, 'refs.json'), JSON.stringify({ feature: 'f'.repeat(40) }));
	const receipts = [];
	for (let round = 0; round < copy.rounds; round++)
		for (const tool of TOOLS) {
			const result = `ts-${tool}-${round}.json`;
			receipts.push({ tool, corpus: 'ts', round, result });
			writeFileSync(join(runs, result), JSON.stringify(resultOf(tool, copy)));
		}
	writeFileSync(join(runs, 'receipts.json'), JSON.stringify(receipts));
	writeFileSync(
		join(runs, 'ts-ts-memory.json'),
		JSON.stringify({ corpus: 'ts', treeBytes: 4_000_000, treeAllocations: 2000, visibleNodes: 1000, rowBytes: 32, largestTreeBytes: 1_000_000, largestParsePeakBytes: 2_000_000 })
	);
	return dir;
}

describe('the oxc speed reference summary', () => {
	it("pairs sittir's process medians with each tool's by round, over every copy", () => {
		const summary = referenceSummary([writeCopy({ rounds: 2 }), writeCopy({ rounds: 2 })]);
		expect(summary.mismatches).toEqual([]);
		const [row] = summary.rows;
		expect(row).toMatchObject({ cpu: 'test cpu', corpus: 'ts', files: 2, bytes: BYTES, copies: 2, oxlintStartupMs: 10, oxlintReportedMs: 40 });
		expect(row!.mbps['object parseMs']).toBeCloseTo(200);
		expect(row!.mbps['oxlint']).toBeCloseTo(40);
		expect(row!.ratios['arena parseMs / oxlint']).toEqual({ ratio: 0.4, range: { low: 0.4, high: 0.4 }, rounds: 4 });
		expect(row!.treeSitter?.['walk / parse']?.ratio).toBe(0.5);
		expect(row!.deepRead?.readBytesPerNode).toBe(50);
		expect(summary.versions).toMatchObject({ oxfmt: '0.9.0', oxlint: '1.2.0', object: 'release', 'ts-walk': '0.25.0', node: 'v26' });
		expect(summary.sittir).toEqual(['f'.repeat(40)]);
		const markdown = referenceMarkdown(summary, 2);
		expect(markdown).toContain('| ts | parse | 200.0 | 100.0 | 0.50 [0.50, 0.50] | 1.00 [1.00, 1.00] | 0.20 [0.20, 0.20] | 0.40 [0.40, 0.40] |');
		expect(markdown).toContain('Output differences: none.');
		expect(markdown).toContain('| ts | 1000 | 4.0 | 4000.0 | 2000 | 2.00 | 0.0 | 32 | 125.00 | 1.0 | 2.0 |');
	});

	it('lists every output difference between storages, copies or tools, and exits 1 on any', () => {
		const out = join(mkdtempSync(join(tmpdir(), 'reference-out-')), 'summary.md');
		expect(summarizeReference(out, [writeCopy({ rounds: 1 }), writeCopy({ rounds: 1, arenaRendered: 'other', tsWalkNodes: 999 })])).toBe(1);
		const { mismatches } = JSON.parse(readFileSync(join(out, '..', 'summary.json'), 'utf8')) as { mismatches: string[] };
		expect(mismatches).toEqual(['ts arena copy 1 round 0: output differs from copy 0 round 0', 'ts ts-walk copy 1 round 0: output differs from copy 0 round 0']);
		expect(readFileSync(out, 'utf8')).toContain('Output differences: ts arena copy 1 round 0');
		expect(summarizeReference(out, [writeCopy({ rounds: 1 })])).toBe(0);
	});

	it('runs as the built script the reference workflow calls, its exit the summary\'s', () => {
		const script = fileURLToPath(new URL('../dist/profile/reference-summary.js', import.meta.url));
		const out = join(mkdtempSync(join(tmpdir(), 'reference-out-')), 'summary.md');
		const env = { ...process.env, GITHUB_STEP_SUMMARY: '' };
		expect(spawnSync(process.execPath, [script, out, writeCopy({ rounds: 1 })], { env, stdio: 'ignore' }).status).toBe(0);
		expect(readFileSync(out, 'utf8')).toContain('Output differences: none.');
		expect(spawnSync(process.execPath, [script, out, writeCopy({ rounds: 1 }), writeCopy({ rounds: 1, arenaRendered: 'other' })], { env, stdio: 'ignore' }).status).toBe(1);
	});
});
