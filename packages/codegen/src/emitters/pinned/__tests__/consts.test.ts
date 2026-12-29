import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { formatSource } from '../../../format-source.ts';
import type { ConstsEmitInput } from '../../inputs/consts-options.ts';
import { emitThroughPin } from './support.ts';

const written = async (input: ConstsEmitInput): Promise<string> => {
	const { text, diagnostics } = emitThroughPin('src/consts.ts', input);
	expect(diagnostics).toEqual([]);
	return formatSource('src/consts.ts', text!);
};

const input: ConstsEmitInput = {
	innerKinds: ['block', 'program']
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the consts module through the pinned builders', () => {
	it('writes the inner sites', async () => {
		const text = await written(input);
		expect(text).toContain("export const INNER_SITES: ReadonlySet<string> = new Set<string>(['block', 'program']);");
	});
});
