// An arena engine that checks structure at run time edits through each
// kind's full `$patch`; a default engine edits through what each setter
// alone needs. Both must leave the same arena behind: the same words and
// bytes at the same addresses, the same counts, the same chunks freed in the
// same order once every handle is released, and the same renders. Each mode
// runs in its own child process (`fixtures/with-parity.mts`), since the
// fixture captures every chunk the process's one native module hands out.
// The checked engine refuses a part of an optional group given without the
// group, which the default engine writes, so the default run is told those
// steps and makes none of them.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const fixture = fileURLToPath(new URL('./fixtures/with-parity.mts', import.meta.url));

function run(grammar: string, mode: 'default' | 'runtime', unmade: Readonly<Record<string, string>> = {}): string[] {
	const out = execFileSync(process.execPath, ['--import', 'tsx', fixture, grammar, mode, '3', JSON.stringify(unmade)], {
		cwd: fileURLToPath(new URL('../..', import.meta.url)),
		encoding: 'utf8',
		env: { ...process.env, SITTIR_BACKEND: 'native' },
		maxBuffer: 256 * 1024 * 1024
	});
	return out.trim().split('\n');
}

function givenWithoutItsGroup(lines: readonly string[]): Record<string, string> {
	const steps = lines.map((line) => JSON.parse(line) as { readonly step?: string; readonly refused?: unknown });
	return Object.fromEntries(steps.flatMap(({ step, refused }) => (step !== undefined && typeof refused === 'string' && / is given without /.test(refused) ? [[step, refused]] : [])));
}

describe('a $with edit of an arena node', () => {
	it.each(['rust', 'typescript', 'python', 'regex', 'scm'])('writes the same arena whether or not the engine checks structure at run time (%s)', (grammar) => {
		const checked = run(grammar, 'runtime');
		const unchecked = run(grammar, 'default', givenWithoutItsGroup(checked));
		const first = checked.findIndex((line, n) => unchecked[n] !== line);
		expect(first === -1 ? undefined : { checked: checked[first], unchecked: unchecked[first] }).toBeUndefined();
		expect(unchecked.length).toBe(checked.length);
		const { summary } = JSON.parse(checked.at(-1)!) as { summary: { setters: number; steps: number } };
		expect(summary.setters).toBeGreaterThan(0);
		expect(summary.steps).toBeGreaterThan(summary.setters);
	}, 120_000);
});
