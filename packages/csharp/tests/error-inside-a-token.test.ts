import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import csharp from '../src/index.ts';

const SOURCE = 'class A<T> where T : class $ ? { }\n';

describe.each(['object', 'arena'] as const)('an error inside a token of one piece (%s storage)', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(csharp, { nodeStorage }));

	it.each(['[field $: A]\nclass A { }\n', SOURCE])('is read with the token, from %j', (source) => {
		const root = engine.parse(source);
		expect(root.$render()).toBe(source);
		expect(root.$errors).toHaveLength(1);
	});

	it('stays in the token when its holder is rebuilt', () => {
		const clause = engine.parse(SOURCE).$query().$descendants.ofType(engine.kinds.TypeParameterConstraintsClause).at(0);
		if (clause === undefined) throw new Error('expected a constraints clause');
		expect(String(clause.$with.bounds(...clause.bounds()).$render())).toContain('class $ ?');
	});
});
