import type { GrammarName } from '@semmetree/model/grammars';
import { roundtripPhases, type RoundtripProfile } from '../validate/roundtrip-profile.ts';
import type { corpusFingerprint } from './storage-common.ts';
import type { NodeStorage } from '@semmetree/types';

export const validationBuckets = ['read-render-parse', 'factory-render-parse', 'ir-render-parse'] as const;
export const validationPhases = ['validator', ...roundtripPhases] as const;
export type ValidationBucket = (typeof validationBuckets)[number];
export interface ValidationBucketSample extends ReturnType<RoundtripProfile['finish']> {
	bucket: ValidationBucket;
	resultSha256: string;
	counts: { total: number; pass: number; fail: number; skip: number; astMatchPass: number };
	timings: Record<(typeof validationPhases)[number], number[]>;
}
export interface ValidationStorageRun {
	grammar: GrammarName;
	storage: NodeStorage;
	pid: number;
	corpus: ReturnType<typeof corpusFingerprint>;
	buckets: ValidationBucketSample[];
	renders?: readonly string[];
	memory?: {
		baseline: NodeJS.MemoryUsage;
		after: NodeJS.MemoryUsage;
		peakRssBytes: number;
		built?: { chunks: number; counts: number };
	};
}

export function bucketFingerprint(row: ValidationBucketSample): string {
	return JSON.stringify([
		row.bucket,
		row.resultSha256,
		row.counts,
		row.work,
		row.render,
		Object.entries(row.phases).map(([phase, measured]) => [phase, measured.calls, measured.throws])
	]);
}
