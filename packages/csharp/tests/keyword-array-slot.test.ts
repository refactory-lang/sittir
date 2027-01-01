import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { dataOf } from '@semmetree/common/utils';
import csharp from '../src/index.ts';

const cs = await sharedEngine(() => createEngine(csharp, { nodeStorage: 'object' }));
const csNative = (await csharp.load()).createNative({ nodeStorage: 'object' });

interface Modifiers {
	readonly _elements: readonly number[];
}

function readModifiers(text: string): number[] {
	const { root } = csNative.parseAndRead(text, { depth: Infinity });
	const modifiers = (root as unknown as { _statements: { _modifiers: Modifiers }[] })._statements[0]!._modifiers;
	return [...modifiers._elements];
}

const classWith = (...modifiers: number[]) => cs.build.classDeclaration({ modifiers, name: 'C', members: cs.build.declarationList([]) } as never);

describe('keyword extraction at an array slot', () => {
	it('loose member kind ids build the keyword arm per element and equal the read', () => {
		const built = classWith(csharp.kinds.StaticKeyword);
		expect((dataOf(built) as { _modifiers: Modifiers })._modifiers._elements).toEqual([cs.kinds.StaticKeyword]);
		expect(readModifiers(built.$render().toString())).toEqual([cs.kinds.StaticKeyword]);
	});

	it('renders repeated modifiers on one line and reparses them', () => {
		const text = classWith(csharp.kinds.PublicKeyword, csharp.kinds.StaticKeyword).$render().toString();
		expect(text).toMatch(/^public static class C\b/);
		expect(readModifiers(text)).toEqual([cs.kinds.PublicKeyword, cs.kinds.StaticKeyword]);
	});

	it('takes the words of its keywords, in the order given', () => {
		const built = cs.build.classDeclaration({ modifiers: ['public', 'static'], name: 'C', members: cs.build.declarationList([]) } as never);
		expect((dataOf(built) as { _modifiers: Modifiers })._modifiers._elements).toEqual([cs.kinds.PublicKeyword, cs.kinds.StaticKeyword]);
	});
});
