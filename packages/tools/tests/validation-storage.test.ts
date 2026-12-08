import { expect, it } from 'vitest';
import { RoundtripProfile } from '../src/validate/roundtrip-profile.ts';
import { bucketFingerprint, validationPhases, type ValidationBucketSample } from '../src/profile/validation-storage.ts';

function bucket(): ValidationBucketSample {
	const profile = new RoundtripProfile();
	profile.candidate('entry', 'source', 'kind', 0, 6);
	profile.output('kind', 'kind', 'source');
	return {
		bucket: 'read-render-parse',
		...profile.finish(),
		resultSha256: 'semantic-result',
		counts: { total: 1, pass: 1, fail: 0, skip: 0, astMatchPass: 1 },
		timings: Object.fromEntries(validationPhases.map((phase) => [phase, [1]])) as ValidationBucketSample['timings']
	};
}

it.each(['result', 'cases', 'output', 'calls'] as const)("moves a bucket's fingerprint with its %s, even when its pass counts agree", (field) => {
	const changed = bucket();
	if (field === 'result') changed.resultSha256 = 'changed-result';
	else if (field === 'cases') changed.work.sha256 = 'different-cases';
	else if (field === 'output') changed.render.calls++;
	else changed.phases.render.calls++;
	expect(bucketFingerprint(changed)).not.toBe(bucketFingerprint(bucket()));
});

it("keeps a bucket's fingerprint when only its timings differ", () => {
	const slower = bucket();
	slower.timings.validator = [9];
	expect(bucketFingerprint(slower)).toBe(bucketFingerprint(bucket()));
});
