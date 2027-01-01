import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REPO_ROOT, allGrammars } from '@semmetree/codegen/grammars';
import { GRAMMAR_SHAPE_EMIT_SCRIPT } from '@semmetree/model/grammars';
import { assertShapesCanBeEmitted, bootstrapGrammar, installCommands, plannedRegistrations } from '../src/bootstrap/grammar.ts';

const SCRATCH = 'zzprobe';
const REGISTRATION_FILES = ['tsconfig.json', 'packages/tools/package.json', 'packages/tools/src/languages.ts'];

describe('grammar registrations', () => {
	for (const grammar of allGrammars()) {
		it(`${grammar} is already registered everywhere every grammar must be named`, () => {
			expect(plannedRegistrations(grammar).map((edit) => edit.path)).toEqual([]);
		});
	}

	it('plans a new grammar into the root tsconfig, the tools dependencies and the LanguageApis map', () => {
		const edits = new Map(plannedRegistrations(SCRATCH).map((edit) => [edit.path, edit.contents]));
		expect([...edits.keys()]).toEqual(REGISTRATION_FILES);
		expect(edits.get('tsconfig.json')).toContain(`{ "path": "./packages/${SCRATCH}/tsconfig.build.json" },`);
		const manifest = JSON.parse(edits.get('packages/tools/package.json')!) as { dependencies: Record<string, string> };
		expect(manifest.dependencies[`@semmetree/${SCRATCH}`]).toBe('workspace:*');
		expect(Object.keys(manifest.dependencies)).toEqual(Object.keys(manifest.dependencies).sort());
		const languages = edits.get('packages/tools/src/languages.ts')!;
		expect(languages).toContain(`import type { ZzprobeAPI } from '@semmetree/${SCRATCH}';\n`);
		expect(languages).toContain(`\treadonly ${SCRATCH}: ZzprobeAPI;\n`);
	});
});

describe('bootstrap-grammar install', () => {
	it('installs the upstream, then emits the new grammar’s shape files', () => {
		expect(installCommands(SCRATCH)).toEqual([
			['pnpm', ['install']],
			['pnpm', ['exec', 'tsx', GRAMMAR_SHAPE_EMIT_SCRIPT, SCRATCH]]
		]);
		expect(existsSync(join(REPO_ROOT, GRAMMAR_SHAPE_EMIT_SCRIPT))).toBe(true);
	});
});

describe('bootstrap-grammar without the pinned build', () => {
	it('stops before writing when it would go on to emit the shape', () => {
		expect(() => assertShapesCanBeEmitted({}, '/nonexistent/pin')).toThrow('packages/cli/src/cli.ts bootstrap');
	});

	it('goes on when no shape is emitted', () => {
		for (const opts of [{ install: false }, { dryRun: true }]) expect(() => assertShapesCanBeEmitted(opts, '/nonexistent/pin')).not.toThrow();
	});
});

describe('bootstrap-grammar --dry-run', () => {
	afterEach(() => vi.restoreAllMocks());

	it('lists the registration edits and writes nothing', async () => {
		const before = REGISTRATION_FILES.map((path) => readFileSync(join(REPO_ROOT, path), 'utf8'));
		const lines: string[] = [];
		vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
			lines.push(String(chunk));
			return true;
		});
		await expect(bootstrapGrammar({ name: SCRATCH, range: '*', dryRun: true })).resolves.toBe(0);
		for (const path of REGISTRATION_FILES) expect(lines).toContain(`would write ${join(REPO_ROOT, path)}\n`);
		expect(REGISTRATION_FILES.map((path) => readFileSync(join(REPO_ROOT, path), 'utf8'))).toEqual(before);
	});
});
