import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import csharp from '../src/index.ts';

describe.each(['object', 'arena'] as const)('an error inside a token of one piece (%s storage)', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(csharp, { nodeStorage }));

	it.each(['[field $: A]\nclass A { }\n', 'class A<T> where T : class $ ? { }\n'])('is read with the token, from %j', (source) => {
		const root = engine.parse(source);
		expect(root.$render()).toBe(source);
		expect(root.$errors).toHaveLength(1);
	});

	it('stays in the token when its holder is rebuilt', () => {
		const list = engine.parse('[field $: A]\nclass A { }\n').$query().$descendants.ofType(engine.kinds.AttributeList).at(0);
		if (list === undefined) throw new Error('expected an attribute list');
		expect(String(list.$with.attributeTargetSpecifier(list.attributeTargetSpecifier()).$render())).toContain('field $:');
	});
});
