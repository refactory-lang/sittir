import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const directory = join(import.meta.dirname, '../../../.github/workflows');
const workflows = readdirSync(directory)
	.filter((name) => name.startsWith('benchmark'))
	.map((name) => ({ name, text: readFileSync(join(directory, name), 'utf8') }));
const stepsOf = (text) => text.split(/^(?=      - )/m);
const lines = (text, pattern) => text.split('\n').filter((line) => pattern.test(line));

test('names no artifact one job hands another by the run attempt, so a rerun of a failed job finds it', () => {
	for (const { name, text } of workflows) {
		const consumed = stepsOf(text)
			.filter((step) => step.includes('actions/download-artifact'))
			.flatMap((step) => lines(step, /^\s+(name|pattern):/));
		const passed = [...consumed, ...lines(text, /^\s+(prefix|PREFIX):/)].filter((line) => line.includes('run_attempt'));
		assert.deepEqual(passed, [], name);
	}
});

test('lets a rerun replace an artifact it names without the attempt', () => {
	for (const { name, text } of workflows) {
		const kept = stepsOf(text)
			.filter((step) => step.includes('actions/upload-artifact'))
			.filter((step) => !/^\s+name: .*run_attempt/m.test(step) && !/^\s+overwrite: true$/m.test(step));
		assert.deepEqual(kept.map((step) => lines(step, /^\s+name:/)[0]?.trim()), [], name);
	}
});

test("reads this run's own bundles wherever a job restores after the run has stored them", () => {
	for (const { name, text } of workflows) {
		for (const job of text.split(/^(?=  [a-z_-]+:$)/m)) {
			if (!/^\s+needs: \[[^\]]*\bstore\b/m.test(job) || !job.includes('BUILD_STORE:')) continue;
			assert.match(job, /BUILD_STORE_INBOX:/, name);
			assert.match(job, /pattern: \S*-bundles-/, name);
		}
	}
});
