import { describe, expect, it } from 'vitest';
import { assembleUnsurfaced, predictedRawGrammarOf } from '../../__tests__/helpers/linked.ts';
import { deriveSurface } from '../model/surface.ts';

const unsurfaced = () => assembleUnsurfaced(predictedRawGrammarOf({ word: { type: 'PATTERN', value: '[a-z]+' } }));

describe('the surface fields before the pass writes them', () => {
	it('refuse a read of a node and of the map', () => {
		const { nodeMap } = unsurfaced();
		const word = nodeMap.nodes.get('word')!;
		expect(() => word.builderPath).toThrow(/surface/);
		expect(() => word.exported).toThrow(/surface/);
		expect(() => nodeMap.irSurface).toThrow(/surface/);
	});

	it('read once the pass has run, and the pass runs once', () => {
		const assembled = unsurfaced();
		deriveSurface(assembled);
		expect(assembled.nodeMap.irSurface.exported).toBeInstanceOf(Set);
		expect(() => deriveSurface(assembled)).toThrow(/surface/);
	});
});
