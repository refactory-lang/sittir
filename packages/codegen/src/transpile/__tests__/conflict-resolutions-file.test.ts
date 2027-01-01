import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EMPTY_CONFLICT_RESOLUTIONS } from '../../dsl/conflict-resolutions.ts';
import { type ConflictResolutionsFile } from '@semmetree/model/conflict-resolutions';
import { REPO_ROOT, allGrammars, grammarPackage } from '../../grammars.ts';
import { generatedRootsFor, worktreeSource } from '../../scripts/generated-manifest.ts';
import {
	conflictResolutionsPath,
	ensureConflictResolutions,
	readConflictResolutions,
	rewriteConflictResolutions,
	writeConflictResolutions
} from '../conflict-resolutions-file.ts';

const derived: ConflictResolutionsFile = {
	...EMPTY_CONFLICT_RESOLUTIONS,
	grammarHash: 'abc',
	resolutions: [
		{
			resolution: { kind: 'AddConflict', symbols: ['a', 'b'] },
			step: 'default',
			sourceChains: [['a'], ['b']],
			conflict: { symbolSequence: ['x'], lookahead: "';'", interpretations: ['a', 'b'] }
		}
	]
};

describe('the resolutions file of a package', () => {
	let dir: string;
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'semmetree-resolutions-'));
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	it('is seeded with the empty set when missing, and left alone when present', () => {
		ensureConflictResolutions({ dir });
		expect(JSON.parse(readFileSync(conflictResolutionsPath({ dir }), 'utf8'))).toEqual(EMPTY_CONFLICT_RESOLUTIONS);
		writeConflictResolutions({ dir }, derived);
		ensureConflictResolutions({ dir });
		expect(JSON.parse(readFileSync(conflictResolutionsPath({ dir }), 'utf8'))).toEqual(derived);
	});

	it('reads back what was written, and the empty set when missing', () => {
		expect(readConflictResolutions({ dir })).toEqual(EMPTY_CONFLICT_RESOLUTIONS);
		writeConflictResolutions({ dir }, derived);
		expect(readConflictResolutions({ dir })).toEqual(derived);
	});

	it('writes each resolution on its own line', () => {
		writeConflictResolutions({ dir }, derived);
		const lines = readFileSync(conflictResolutionsPath({ dir }), 'utf8').split('\n').map((line) => line.trim().replace(/,$/, ''));
		for (const resolution of derived.resolutions) expect(lines).toContain(JSON.stringify(resolution));
	});

	it('is rewritten in the writer\'s format when its text differs, with its content unchanged', () => {
		mkdirSync(join(dir, '.smtree'), { recursive: true });
		writeFileSync(conflictResolutionsPath({ dir }), JSON.stringify(derived, null, 2));
		rewriteConflictResolutions({ dir });
		const text = readFileSync(conflictResolutionsPath({ dir }), 'utf8');
		writeConflictResolutions({ dir }, derived);
		expect(readFileSync(conflictResolutionsPath({ dir }), 'utf8')).toBe(text);
		expect(JSON.parse(text)).toEqual(derived);
	});

	it('writes each section\'s resolutions sorted by their symbol sets, so a re-derivation diffs only in what changed', () => {
		const record = (symbols: string[]) => ({ ...derived.resolutions[0]!, resolution: { kind: 'AddConflict' as const, symbols } });
		const file = { ...derived, resolutions: [record(['b', 'c']), record(['a', 'z'])], bound: { grammarHash: 'g', resolutions: [record(['y']), record(['x'])] } };
		writeConflictResolutions({ dir }, file);
		const read = readConflictResolutions({ dir });
		expect(read.resolutions.map((entry) => entry.resolution.symbols)).toEqual([['a', 'z'], ['b', 'c']]);
		expect(read.bound.resolutions.map((entry) => entry.resolution.symbols)).toEqual([['x'], ['y']]);
	});

	it('is not rewritten when the content is unchanged', () => {
		writeConflictResolutions({ dir }, derived);
		const before = statSync(conflictResolutionsPath({ dir })).mtimeMs;
		writeConflictResolutions({ dir }, derived);
		expect(statSync(conflictResolutionsPath({ dir })).mtimeMs).toBe(before);
	});
});

describe.each(allGrammars())('%s resolutions are a verified generated output', (grammar) => {
	it('resolutions.json is a tracked file under one of the grammar\'s generated roots', () => {
		const path = relative(REPO_ROOT, conflictResolutionsPath(grammarPackage(grammar)));
		expect(generatedRootsFor(grammar).some((root) => path.startsWith(`${root}/`))).toBe(true);
		expect(worktreeSource().visible.has(path)).toBe(true);
	});
});
