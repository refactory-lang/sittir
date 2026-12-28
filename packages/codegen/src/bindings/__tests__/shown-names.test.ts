import { describe, expect, it } from 'vitest';
import type { ModelNode, SlotModel } from '../facts.ts';
import { modelNode, slotNameOf } from '../routes.ts';

const node = (kind: string, shownAs: readonly string[] = [], foldedInto?: string): ModelNode =>
	({ kind, shownAs, slots: [], ...(foldedInto === undefined ? {} : { foldedInto }) }) as unknown as ModelNode;
const modelOf = (...nodes: readonly ModelNode[]): SlotModel => new Map(nodes.map((at) => [at.kind, at]));
const found = (model: SlotModel, kind: string): string | undefined => modelNode(model, kind)?.kind;

describe('a kind named as the parser shows it', () => {
	it('is the node of that name, before any node shown under it', () => {
		expect(found(modelOf(node('chain'), node('_chain', ['chain'])), 'chain')).toBe('chain');
	});

	it('is the one node the model stamps with the name, and no node its spelling alone suggests', () => {
		expect(found(modelOf(node('_chain', ['chain'])), 'chain')).toBe('_chain');
		expect(found(modelOf(node('_links', ['chain'])), 'chain')).toBe('_links');
		expect(found(modelOf(node('_chain')), 'chain')).toBeUndefined();
	});

	it('is the node the others are folded into where several are shown under the name, and none where they are apart', () => {
		const ended = node('_ended', ['ended']);
		expect(found(modelOf(node('_member_ended', ['ended'], '_ended'), ended), 'ended')).toBe('_ended');
		expect(found(modelOf(node('_member_ended', ['ended']), ended), 'ended')).toBeUndefined();
	});
});

describe('the name of a slot', () => {
	it('is its capture, else its property name as it stands', () => {
		expect(slotNameOf(new Map([['extern_modifier', 'extern']]), 'extern_modifier', 'externModifier')).toBe('extern');
		expect(slotNameOf(new Map(), 'extern_modifier', 'externModifier')).toBe('externModifier');
	});
});
