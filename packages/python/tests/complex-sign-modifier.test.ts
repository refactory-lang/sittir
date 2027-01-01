import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import type { NodeStorageOptions } from '@semmetree/types';
import python from '../src/index.ts';

type Read = { readonly $path?: string; readonly [key: string]: unknown };

const STORAGES: readonly (readonly [string, NodeStorageOptions])[] = [
	['arena storage', {}],
	['object storage', { nodeStorage: 'object' }]
];

const caseOf = (pattern: string): string => `match x:\n    case ${pattern}:\n        pass\n`;

const complexIn = (value: unknown): Read | undefined => {
	if (value === null || typeof value !== 'object') return undefined;
	if (typeof (value as Read).$path === 'string' && (value as Read).$path!.startsWith('pattern.expression.binary.arithmetic'))
		return value as Read;
	for (const item of Object.values(value)) {
		const found = complexIn(item);
		if (found !== undefined) return found;
	}
	return undefined;
};

describe.each(STORAGES)("a complex pattern's leading minus is a modifier, in %s", (_storage, storage) => {
	const engineOf = () => createEngine(python, { api: 'strict', ...storage });
	it('reads the minus as a modifier of the pattern', async () => {
		using engine = await engineOf();
		const runtime = await portableOn(engine);
		const read = (pattern: string): Read | undefined => complexIn(runtime.read(runtime.engine.parse(caseOf(pattern))));
		expect(read('-1+2j')).toMatchObject({ $path: 'pattern.expression.binary.arithmetic.add', $modifiers: ['negative'] });
		expect(read('-1-2j')).toMatchObject({ $path: 'pattern.expression.binary.arithmetic.subtract', $modifiers: ['negative'] });
		expect(read('1+2j')).toMatchObject({ $path: 'pattern.expression.binary.arithmetic.add' });
		expect(read('1+2j')).not.toHaveProperty('$modifiers');
	});

	it('reads and builds a pattern back with its minus, and one without it without', async () => {
		using engine = await engineOf();
		const runtime = await portableOn(engine);
		const roundTrip = (source: string): string =>
			String(runtime.engine.render(runtime.build(runtime.read(runtime.engine.parse(source)) as never) as never));
		for (const pattern of ['-1 + 2j', '-1 - 2j', '1 + 2j']) expect(roundTrip(caseOf(pattern))).toBe(caseOf(pattern));
	});
});
