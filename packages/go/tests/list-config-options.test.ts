import { expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import go from '../src/index.ts';

it("takes a list's separator as a key of its config when inputs are checked", async () => {
	using engine = await createEngine(go, { verifyStructure: 'runtime' });
	const { build, kinds } = engine;
	const items = [build.varSpec({ names: ['a'], type: 'E' }), build.varSpec({ names: ['b'], type: 'E' })] as const;
	const keyed = build.varSpecs({ items, separator: kinds.Semi });
	expect(keyed.$render().toString()).toBe(build.varSpecs({ separator: kinds.Semi }, items).$render().toString());
});
