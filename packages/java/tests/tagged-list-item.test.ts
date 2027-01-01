import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(java, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(java, { nodeStorage: 'object' }))
};

describe.each(Object.entries(engines))('a config that names one item of a list, given to what holds the list, in %s storage', (_, engine) => {
	const text = (node: object): string => String(engine.render(node as never)).replace(/\s+/g, '');
	const { GenericType: $type } = engine.kinds;
	const item = { $type, type: 'List', typeArguments: engine.build.typeArguments('T') } as const;

	it('builds the item, as two of them build two', () => {
		expect(text(engine.build.superInterfaces(item, item))).toBe('implementsList<T>,List<T>');
		expect(text(engine.build.superInterfaces(item))).toBe('implementsList<T>');
		expect(text(engine.build.permits(item))).toBe('permitsList<T>');
	});
});
