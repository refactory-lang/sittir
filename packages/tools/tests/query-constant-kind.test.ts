import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '@semmetree/python';
import rust from '@semmetree/rust';
import typescript from '@semmetree/typescript';
import { releaseTrackedEngines } from './helpers/track-engines.ts';

vi.mock('@semmetree/common', async (importOriginal) => (await import('./helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@semmetree/common')>()));
afterAll(releaseTrackedEngines);

describe.each(['object', 'arena'] as const)('a query over %s storage', (nodeStorage) => {
	it('hands out a constant kind as its bare id, which a builder takes', async () => {
		using ts = await createEngine(typescript, { nodeStorage });
		const program = ts.parse('f(this, null);\n');
		const found = ts.kinds.This;
		expect(program.$query().$descendants.ofType(ts.kinds.This).find()).toBe(found);
		expect(program.$query().$descendants.ofType(ts.kinds.Null).find()).toBe(ts.kinds.Null);
		expect(ts.render(ts.build.awaitExpression(found)).toString()).toBe('await this');
	});

	it('does so in rust and python', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		const file = rs.parse('fn f(self) { g(self); }\n');
		expect(file.$query().$descendants.ofType(rs.kinds.Self).find()).toBe(rs.kinds.Self);
		using py = await createEngine(python, { nodeStorage });
		const module = py.parse('f(None, True)\n');
		expect(module.$query().$descendants.ofType(py.kinds.None).find()).toBe(py.kinds.None);
		expect(module.$query().$descendants.ofType(py.kinds.True).find()).toBe(py.kinds.True);
	});
});
