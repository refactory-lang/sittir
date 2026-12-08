import { describe, expect, it } from 'vitest';
import { assembleUnsurfaced, predictedRawGrammarOf } from '../../__tests__/helpers/linked.ts';
import { EmitHaltedError } from '../../types/diagnostics.ts';
import { isNodeRef, storageKindOfRef, storageNodeOf, type AssembledNode } from '../model/node-map.ts';
import type { RawGrammar } from '../types.ts';

const SYM = (name: string) => ({ type: 'SYMBOL', name });
const STRING = (value: string) => ({ type: 'STRING', value });
const PATTERN = (value: string) => ({ type: 'PATTERN', value });
const SEQ = (...members: unknown[]) => ({ type: 'SEQ', members });
const CHOICE = (...members: unknown[]) => ({ type: 'CHOICE', members });
const FIELD = (name: string, content: unknown) => ({ type: 'FIELD', name, content });
const ALIAS = (content: unknown, value: string, named = true) => ({ type: 'ALIAS', content, named, value });

const qualified = (separator: string, name: string, qualifier: unknown = FIELD('qualifier', SYM('word'))) => SEQ(qualifier, STRING(separator), FIELD('name', SYM(name)));

const grammarOf = (rules: Record<string, unknown>, merged: boolean): RawGrammar => ({
	...predictedRawGrammarOf({ program: SEQ(ALIAS(SYM('scoped'), 'path'), ALIAS(SYM('scoped_type'), 'path')), ...rules, word: PATTERN('[a-z]+'), type_word: PATTERN('[A-Z][a-z]*') }),
	...(merged ? { bindingEffects: [{ kind: 'merge', name: 'path', kinds: ['scoped', 'scoped_type'] }] } : {})
} as RawGrammar);

const blockingCodes = (raw: RawGrammar): readonly string[] => {
	try {
		assembleUnsurfaced(raw);
		return [];
	} catch (error) {
		if (!(error instanceof EmitHaltedError)) throw error;
		return error.blocking.map((diagnostic) => diagnostic.code);
	}
};

const valueKinds = (node: AssembledNode, slot: string): readonly string[] =>
	storageNodeOf(node)
		.slots.find((each) => each.name === slot)!
		.values.flatMap((value) => (isNodeRef(value) && value.node !== undefined ? [storageKindOfRef(value.node)] : []))
		.sort();

describe('a merge folds its kinds into one display node', () => {
	const rules = { scoped: qualified('::', 'word'), scoped_type: qualified('::', 'type_word') };

	it('stamps each kind into the fold, not user-facing, and gives the display every value its kinds hold', () => {
		const { nodeMap } = assembleUnsurfaced(grammarOf(rules, true));
		const display = nodeMap.nodes.get('path')!;
		expect(display.foldedKinds?.map((kind) => kind.kind)).toEqual(['scoped', 'scoped_type']);
		for (const kind of ['scoped', 'scoped_type']) {
			const node = nodeMap.nodes.get(kind)!;
			expect(node.foldedInto).toBe(display);
			expect(node.userFacing).toBe(false);
			expect(nodeMap.nodeByKindId.get(node.kindId!)).toBe(display);
		}
		expect(valueKinds(display, 'name')).toEqual(['type_word', 'word']);
		expect(valueKinds(nodeMap.nodes.get('scoped')!, 'name')).toEqual(['word']);
	});

	it('refuses kinds whose slots differ in requiredness, naming the first difference', () => {
		expect(blockingCodes(grammarOf({ ...rules, scoped_type: qualified('::', 'type_word', CHOICE(FIELD('qualifier', SYM('word')), { type: 'BLANK' })) }, true))).toEqual(['merge-shape-differs']);
	});

	it('refuses kinds whose templates differ, though their slots agree', () => {
		expect(blockingCodes(grammarOf({ ...rules, scoped_type: qualified('.', 'type_word') }, true))).toEqual(['merge-shape-differs']);
	});
});

describe('a display over several kinds that no merge declares', () => {
	it('is refused with alias-envelope-storage-count', () => {
		expect(blockingCodes(grammarOf({ scoped: qualified('::', 'word'), scoped_type: qualified('::', 'type_word') }, false))).toEqual(['alias-envelope-storage-count']);
	});

	it('passes when the kinds it shows are terminals', () => {
		const raw = predictedRawGrammarOf({ program: SEQ(ALIAS(STRING('a'), 'letter'), ALIAS(STRING('b'), 'letter')) }) as RawGrammar;
		expect(blockingCodes(raw)).toEqual([]);
	});
});
