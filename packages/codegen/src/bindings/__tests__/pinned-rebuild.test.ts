import { describe, expect, it } from 'vitest';
import { runPinned } from '../read.ts';

describe('the pinned child rebuilds the items of a file through the pinned builders', () => {
	it('answers each top-level item with its source and its rebuilt render', async () => {
		const items = await runPinned('rebuildFile', { language: 'typescript', source: 'type T = Foo<Bar>;\ntype U = string;\n' });
		expect(items.map((item) => item.source)).toEqual(['type T = Foo<Bar>;', 'type U = string;']);
		expect(items.map((item) => item.result)).toEqual([{ rendered: 'type T = Foo<Bar>;' }, { rendered: 'type U = string;' }]);
	}, 120_000);

	it('answers a refusal, naming the kind, for an item the pinned builders cannot rebuild', async () => {
		const [item] = await runPinned('rebuildFile', { language: 'typescript', source: 'import a from "b";\n' });
		expect(item?.result).toEqual({ refused: expect.stringMatching(/^no builder for /) });
	}, 120_000);
});
