import { expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '@semmetree/rust';

import { loadSlotAccessorOf, slotValuesOf } from '../common.ts';

const engine = await sharedEngine(() => createEngine(rust, { nodeStorage: 'object' }));

it('gives no value for a list whose wrapper is left out, of a parsed and of a built node alike', async () => {
	const accessorOf = await loadSlotAccessorOf('rust');
	const [parsed] = engine.parse('fn f() {}').statements();
	const built = engine.build.functionItem({ name: 'f', parameters: [], body: engine.build.block() });
	expect(built.typeParameters()).toEqual([]);
	for (const node of [parsed!, built]) expect(new Map(slotValuesOf(node as never, accessorOf)).get('_type_parameters')).toBeUndefined();
});
