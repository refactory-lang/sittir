import { tmpdir } from 'node:os';
import { describe, expect, it, vi } from 'vitest';
import type { EmitModule, EmitRequest } from '../../emitters/inputs/index.ts';
import { generate } from '../../generate.ts';

const requests: { readonly grammar: string; readonly request: EmitRequest }[] = [];

vi.mock('../read.ts', async (importOriginal) => {
	const real = await importOriginal<typeof import('../read.ts')>();
	return {
		...real,
		emitModule: (grammar: string, request: EmitRequest) => {
			requests.push({ grammar, request });
			return real.emitModule(grammar, request);
		}
	};
});

const sentBy = async (outputDir: string): Promise<Map<EmitModule, string>> => {
	requests.length = 0;
	await generate({ grammar: 'regex', outputDir });
	return new Map(requests.map(({ request }) => [request.module, JSON.stringify(request)]));
};

describe('the emit requests of a generation', () => {
	it('are the same whichever folder it writes to, so one stored emit serves every folder', async () => {
		const first = await sentBy(`${tmpdir()}/semmetree-emit-destination-a/src`);
		const second = await sentBy(`${tmpdir()}/semmetree-emit-destination-b/src`);
		expect(first.size).toBeGreaterThan(0);
		expect(second).toEqual(first);
	}, 120_000);
});
