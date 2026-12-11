import { describe, expect, it } from 'vitest';
import { buildUnsurfacedNodeMap } from '../../../__tests__/helpers/synth-node-map.ts';
import { CHOICE, FIELD, OPTIONAL, PATTERN, SEQ, STRING, SYMBOL } from '../../../types/rule-types.ts'; // @rule-type-consts
import type { NodeOrTerminal } from '../node-map.ts';
import { deriveSurface } from '../surface.ts';

const word = (name: string) => ({ type: FIELD, name, content: { type: PATTERN, value: '[a-z]+' } });

function mapSharingOneRef(order: readonly ['clause', 'other'] | readonly ['other', 'clause']) {
	const holders = {
		clause: { type: SEQ, members: [{ type: STRING, value: 'catch' }, { type: OPTIONAL, content: { type: SYMBOL, name: 'clause_group' } }, word('body')] },
		other: { type: SEQ, members: [{ type: STRING, value: 'else' }, { type: CHOICE, members: [{ type: SYMBOL, name: 'left_arm' }, { type: SYMBOL, name: 'right_arm' }] }] }
	};
	const assembled = buildUnsurfacedNodeMap({
		root: { type: SEQ, members: [{ type: STRING, value: 'x' }, { type: SYMBOL, name: order[0] }, { type: SYMBOL, name: order[1] }] },
		[order[0]]: holders[order[0]],
		[order[1]]: holders[order[1]],
		clause_group: { type: SEQ, members: [{ type: STRING, value: '(' }, word('parameter'), { type: OPTIONAL, content: word('type') }, { type: STRING, value: ')' }], annotations: { hoisted: true } },
		left_arm: { type: SEQ, members: [{ type: STRING, value: 'l' }, word('name')] },
		right_arm: { type: SEQ, members: [{ type: STRING, value: 'r' }, word('name')] }
	});
	const slotOf = (kind: string): NodeOrTerminal[] => {
		const node = assembled.nodeMap.nodes.get(kind)!;
		if (node.modelType === 'alias') throw new Error(`${kind} has no slots`);
		return node.slots.find((slot) => slot.name !== 'body')!.values as NodeOrTerminal[];
	};
	slotOf('other')[0] = slotOf('clause')[0]!;
	return assembled;
}

describe('a value ref two holders share', () => {
	it('is refused when the seated holder is visited first', () => {
		expect(() => deriveSurface(mapSharingOneRef(['clause', 'other']))).toThrow(/held under two seats/);
	});

	it('is refused when the unseated holder is visited first', () => {
		expect(() => deriveSurface(mapSharingOneRef(['other', 'clause']))).toThrow(/held under two seats/);
	});
});
