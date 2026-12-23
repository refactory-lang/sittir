import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';
import type * as T from '../src/types.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

describe.each(engines)('a node given where its wrapper goes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;
	const assertion = engine.parse('assert a\n').$query().$descendants.find((node) => typeof node === 'object' && python.is.assertStatement(node)) as T.AssertStatement.Parsed;

	it("builds what the wrapper's own builder builds from it", () => {
		const loop = build.whileStatement({ condition: 'x', body: [build.returnStatement('z')], alternative: assertion });
		expect(loop.alternative()).toMatchObject({ $type: kinds.SuiteInline });
		expect(String(loop)).toBe(`while x:\n    return z\n${String(build.elseClause(assertion))}`);
	});
});
