import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createEngine, snapshotOf } from '@sittir/common';
import rust from '../src/index.ts';

const engine = await createEngine(rust);

function commentOf(statement: { $trivia: { leading(): unknown } }): object {
	const comment = (statement.$trivia.leading() as unknown[]).find((entry) => typeof entry === 'object');
	if (comment === undefined) throw new Error('expected a leading comment');
	return comment as object;
}

describe('a parsed comment written into another tree is held there as data of its own', () => {
	it("keeps rendering once nothing else names the comment's parse, and holds none of it: only a parsed root's own tree is live, and in arena storage none is", () => {
		// A collection can only be forced under `--expose-gc`, so the case runs
		// in a child process that reports the render before and after.
		const fixture = fileURLToPath(new URL('../../common/tests/fixtures/written-trivia-release.mts', import.meta.url));
		const out = execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', fixture], {
			cwd: fileURLToPath(new URL('..', import.meta.url)),
			encoding: 'utf8',
			env: { ...process.env, SITTIR_BACKEND: 'native' }
		});
		const printed = (live: number): object => ({ before: '// c\nfn r() {}\n', after: '// c\nfn r() {}\n', live });
		expect(JSON.parse(out.trim().split('\n').at(-1) ?? '')).toEqual({
			arena: { parsed: printed(0), built: printed(0) },
			object: { parsed: printed(1), built: printed(0) }
		});
	}, 60_000);

	it('renders the written comment in its tree, and snapshots it without a coordinate, rendering alike after a JSON round trip', () => {
		const root = engine.parse('// c\nfn a() {}\n\nfn b() {}\n');
		const [a, b] = root.statements();
		if (a === undefined || b === undefined || typeof a === 'number' || typeof b === 'number') throw new Error('expected two items');
		b.$update((draft) => {
			draft.$trivia.with({ leading: [commentOf(a) as never] });
		});
		expect(root.$render()).toBe('// c\nfn a() {}\n\n// c\nfn b() {}\n');
		const snapshot = snapshotOf(root);
		const json = JSON.stringify(snapshot);
		expect(json).not.toContain('$treeHandle');
		expect(engine.render(JSON.parse(json)).toString()).toBe(engine.render(snapshot).toString());
	});
});
