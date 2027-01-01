import { describe, it, expect } from 'vitest';
import type { AnyUntypedNode } from '@semmetree/types';
import { createRenderHandle, nativeLanguageEngine, type SemmetreeEngine } from '../src/engine.ts';

const writesNoFile = (): never => {
	throw new Error('a fake engine writes no file');
};

function fakeSemmetreeEngine() {
	const calls: { render: unknown[]; disposed: number } = { render: [], disposed: 0 };
	let reads = 0;
	const engine = {
		render(node: AnyUntypedNode, options?: unknown) {
			calls.render.push(options);
			return createRenderHandle(
				() => `rendered:${String(node.$type)}`,
				writesNoFile,
				writesNoFile
			);
		},
		dispose() {
			calls.disposed++;
		},
		diagnostics: {
			buildProfile: 'release',
			parseAndRead(source: string) {
				reads++;
				return { root: { $type: 1, $span: { start: 0, end: source.length } }, tree: { source, read: reads } };
			}
		}
	};
	return { engine: engine as unknown as SemmetreeEngine, calls };
}

describe('nativeLanguageEngine', () => {
	it('passes no per-call options when the call has none', () => {
		const { engine, calls } = fakeSemmetreeEngine();
		const native = nativeLanguageEngine(engine);
		expect(native.render({ $type: 7 }).toString()).toBe('rendered:7');
		expect(calls.render).toEqual([undefined]);
	});

	it('passes flat per-call options as the native render options, and none for an empty object', () => {
		const { engine, calls } = fakeSemmetreeEngine();
		const native = nativeLanguageEngine<never>(engine);
		native.render({ $type: 7 }, { indent: '\t' } as never);
		native.render({ $type: 7 }, {} as never);
		expect(calls.render).toEqual([{ options: { indent: '\t' } }, undefined]);
	});

	it('disposes through the native engine', () => {
		const { engine, calls } = fakeSemmetreeEngine();
		const native = nativeLanguageEngine(engine);
		native.dispose();
		expect(calls.disposed).toBe(1);
	});
});
