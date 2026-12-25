import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/* eslint-disable @typescript-eslint/no-explicit-any */
const EXPIRED = 'this node was read before an edit changed its tree';
const flat = (node: unknown): string => String(node).replace(/\s+/g, ' ').trim();

// A view looks for a replaced root only in a process that has replaced one, so each case loads the modules anew: the
// root it replaces is the first.
describe.each(['object', 'arena'] as const)('the first root a process replaces, in %s storage', (nodeStorage) => {
	let engine: any;
	let build: any;
	let update: (node: any, edit: (draft: any, build: any) => void) => void;
	beforeEach(async () => {
		vi.resetModules();
		const { default: rust } = await import('../../rust/src/index.ts');
		({ updateDraft: update } = (await import('../src/with-draft.ts')) as any);
		engine = await rust.createEngine({ nodeStorage });
		({ build } = engine);
	});
	afterEach(() => {
		engine.dispose();
		vi.resetModules();
	});

	const parameter = (name: string): any => build.parameter({ name, type: build.identifier('T') });
	const functionOf = (name: string, ...parameters: unknown[]): any => build.functionItem({ name, parameters, body: build.block() });

	it('leaves a view read before the update out of date', () => {
		const fn = functionOf('f', parameter('a'));
		const [a] = fn.parameters();
		update(fn, (draft) => void (draft.name = 'g'));
		expect(() => update(a, () => {})).toThrow(EXPIRED);
	});

	it('is followed by the handle of the tree a node in it was updated in', () => {
		const p = parameter('x');
		const fn = functionOf('f', p);
		update(p, (draft) => void (draft.name = 'z'));
		expect(flat(fn)).toBe('fn f(z: T) {}');
		expect(() => update(p, () => {})).toThrow(EXPIRED);
	});

	it.runIf(nodeStorage === 'object')('leaves a view read in a call that then failed out of date', () => {
		const p = parameter('x');
		let name: any;
		const stop = (): never => {
			name = p.name();
			throw new Error('stop');
		};
		expect(() => build.functionItem({ name: 'f', parameters: [p], get body(): never { return stop(); } })).toThrow('stop');
		expect(() => update(name, () => {})).toThrow(EXPIRED);
		expect(flat(functionOf('g', p))).toBe('fn g(x: T) {}');
	});
});
