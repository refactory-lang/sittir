import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { currentHandle } from '@semmetree/common/utils';
import typescript from '../src/index.ts';

const handleOf = async (verifyStructure: 'runtime' | undefined) => {
	const ts = await createEngine(typescript, { nodeStorage: 'object', ...(verifyStructure === undefined ? {} : { verifyStructure }) });
	let handle: unknown;
	const probe = {
		get $type(): undefined {
			handle = currentHandle();
			return undefined;
		}
	};
	try {
		(ts.build as unknown as Record<string, (value: unknown) => unknown>)['expressionStatement']!(probe);
	} catch {
		// the probe is not a node; only the handle in scope is read
	}
	ts.dispose();
	return handle as { readonly admit?: unknown };
};

describe('the structure check costs nothing when it is off', () => {
	it('gives the default mode a handle with no admit, so a call site evaluates no arguments', async () => {
		expect((await handleOf(undefined)).admit).toBeUndefined();
	});

	it('gives the runtime mode an admit', async () => {
		expect(typeof (await handleOf('runtime')).admit).toBe('function');
	});

	it('calls admit optionally at every generated site', () => {
		const dir = new URL('../src/factories/', import.meta.url);
		for (const file of readdirSync(dir).filter((name) => name.endsWith('.ts'))) {
			const text = readFileSync(new URL(file, dir), 'utf8');
			expect(text.match(/\.admit\(/g) ?? [], file).toEqual([]);
		}
	});
});
