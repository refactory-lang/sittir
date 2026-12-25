import { describe, expect, it } from 'vitest';
import { completeRenderModule, type RustRenderModuleParts } from '../render-module.ts';
import type { NodeRsEmitInput, RenderHashEmitInput } from '../inputs/render-module.ts';

const parts = (nodeRs: string): RustRenderModuleParts => ({
	nodeRs: { path: 'node.rs', contents: nodeRs },
	helperSlotReads: [],
	optionsInput: {} as RustRenderModuleParts['optionsInput'],
	recordsInput: {} as RustRenderModuleParts['recordsInput']
});

async function complete(grammar: 'rust' | 'python', nodeRs = 'fn render_a() {}') {
	const inputs = new Map<string, unknown>();
	const emit = await completeRenderModule(grammar, parts(nodeRs), async (module, _path, input) => {
		inputs.set(module, input);
		return module === 'src/render/node.rs' ? (input as NodeRsEmitInput).items.map((item) => item.text).join('') : module;
	});
	return { emit, hashRs: inputs.get('src/render/hash.rs') as RenderHashEmitInput, hashTs: inputs.get('src/hash.ts') as RenderHashEmitInput };
}

describe('completeRenderModule', () => {
	it('writes each file to its per-grammar path', async () => {
		const { emit } = await complete('rust');
		expect([emit.optionsRs.path, emit.hashRs.path, emit.hashTs.path, emit.recordsTs.path]).toEqual([
			'rust/crates/sittir-rust/src/render/options.rs',
			'rust/crates/sittir-rust/src/render/hash.rs',
			'packages/rust/src/hash.ts',
			'packages/rust/src/records.ts'
		]);
	});

	it('bakes one hash of node.rs and options.rs into both hash files', async () => {
		const { hashRs, hashTs } = await complete('python');
		const other = await complete('python', 'fn render_b() {}');
		expect(hashRs.hash).toMatch(/^[0-9a-f]{64}$/);
		expect(hashTs).toEqual(hashRs);
		expect(other.hashRs.hash).not.toBe(hashRs.hash);
	});
});
