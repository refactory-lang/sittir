import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import type { NodeStorageOptions } from '@semmetree/types';
import rust from '../src/index.ts';

type Read = { readonly $path?: string; readonly [key: string]: unknown };

const STORAGES: readonly (readonly [string, NodeStorageOptions])[] = [
	['arena storage', {}],
	['object storage', { nodeStorage: 'object' }]
];

const implOf = (receiver: string): string => `impl S {\n    fn f(${receiver}) {}\n}\n`;

const receiverIn = (value: unknown): Read | undefined => {
	if (value === null || typeof value !== 'object') return undefined;
	if (
		typeof (value as Read).$path === 'string' &&
		/^declaration\.parameter\.(receiver|self)/.test((value as Read).$path!)
	)
		return value as Read;
	for (const item of Object.values(value)) {
		const found = receiverIn(item);
		if (found !== undefined) return found;
	}
	return undefined;
};

describe.each(STORAGES)("a receiver's & is a modifier, in %s", (_storage, storage) => {
	const engineOf = () => createEngine(rust, { api: 'strict', ...storage });
	it('reads the & as a modifier of the receiver', async () => {
		using engine = await engineOf();
		const runtime = await portableOn(engine);
		const read = (receiver: string): Read | undefined =>
			receiverIn(runtime.read(runtime.engine.parse(implOf(receiver))));
		expect(read('&self')).toMatchObject({ $modifiers: ['reference'] });
		expect(read('&mut self')?.$modifiers).toEqual(expect.arrayContaining(['reference', 'mutable']));
		expect(read('self')).not.toHaveProperty('$modifiers');
		expect(read('mut self')).toMatchObject({ $modifiers: ['mutable'] });
	});

	it('reads and builds a receiver back with its &, and one without it without', async () => {
		using engine = await engineOf();
		const runtime = await portableOn(engine);
		const roundTrip = (source: string): string =>
			String(runtime.engine.render(runtime.build(runtime.read(runtime.engine.parse(source)) as never) as never));
		for (const receiver of ['&self', '&mut self', 'self', 'mut self'])
			expect(roundTrip(implOf(receiver))).toBe(implOf(receiver));
	});
});
