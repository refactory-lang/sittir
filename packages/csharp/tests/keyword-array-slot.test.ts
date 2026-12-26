import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import { dataOf } from '@sittir/common/utils';
import csharp from '../src/index.ts';

const cs = await sharedEngine(() => createEngine(csharp, { nodeStorage: 'object' }));
const csNative = (await csharp.load()).createNative({ nodeStorage: 'object' });

function readModifiers(text: string): number[] {
	const { root } = csNative.parseAndRead(text, { depth: Infinity });
	const modifiers = (root as unknown as { _top_level_items: { _modifier: unknown }[] })._top_level_items[0]!._modifier;
	return [modifiers].flat() as number[];
}

const classWith = (...modifiers: number[]) => cs.build.classDeclaration({ modifiers, name: 'C', declarationListBody: cs.build.declarationList([]) } as never);

describe('keyword extraction at an array slot', () => {
	it('loose member kind ids build the keyword arm per element and equal the read', () => {
		const built = classWith(csharp.kinds.StaticKeyword);
		expect([(dataOf(built) as { _modifier: unknown })._modifier].flat()).toEqual([cs.kinds.StaticKeyword]);
		expect(readModifiers(built.$render().toString())).toEqual([cs.kinds.StaticKeyword]);
	});

	it('renders repeated modifiers on one line and reparses them', () => {
		const text = classWith(csharp.kinds.PublicKeyword, csharp.kinds.StaticKeyword).$render().toString();
		expect(text).toMatch(/^public static class C\b/);
		expect(readModifiers(text)).toEqual([cs.kinds.PublicKeyword, cs.kinds.StaticKeyword]);
	});
});
