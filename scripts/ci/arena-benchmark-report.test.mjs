import assert from 'node:assert/strict';
import test from 'node:test';
import { verify } from './arena-benchmark-report.mjs';

test('interval verification rejects runtime or commit changes', () => {
	const before = {
		commit: 'one',
		sections: { source: { hashes: { 'a.ts': 'original' } } },
		workingTreeDiffSha256: 'clean'
	};
	verify(before, structuredClone(before));
	assert.throws(() => verify(before, { ...before, commit: 'two' }), /commit changed/);
	const after = structuredClone(before);
	after.sections.source.hashes['a.ts'] = 'modified';
	assert.throws(() => verify(before, after), /runtime inputs changed/);
});
