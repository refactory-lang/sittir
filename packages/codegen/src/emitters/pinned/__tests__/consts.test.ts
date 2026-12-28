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
	innerKinds: ['block', 'program'],
	bitflags: [
		{ name: 'Modifiers', kind: 'function_item', field: 'modifiers', none: true, members: [{ name: 'Async', shift: 0 }, { name: 'Unsafe', shift: 1 }] },
		{ name: 'Required', kind: 'param', field: 'flags', none: false, members: [{ name: 'Le', shift: 0 }, { name: 'Ge', shift: 1 }] }
	]
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the consts module through the pinned builders', () => {
	it('writes inner sites and bitflag enums', async () => {
		const text = await written(input);
		expect(text).toContain("export const INNER_SITES: ReadonlySet<string> = new Set<string>(['block', 'program']);");
		expect(text).toMatch(/export enum Modifiers \{\s*None = 0,\s*Async = 1 << 0,\s*Unsafe = 1 << 1,?\s*\}/);
		expect(text).toMatch(/export enum Required \{\s*Le = 1 << 0,\s*Ge = 1 << 1,?\s*\}/);
	});
});
