import { describe, expect, it } from 'vitest';
import { gapsOf, type RebuildItem } from '../src/census/rebuild-gaps.ts';

const item = (index: number, source: string, language: RebuildItem['language'] = 'rust', file = 'a.rs'): RebuildItem => ({
	file,
	index,
	language,
	source
});

describe('gapsOf', () => {
	it('counts an item whose render equals its source as equal', () => {
		const report = gapsOf([item(0, 'fn a() {}')], (it) => ({ rendered: it.source }));
		expect(report).toEqual({ items: 1, equal: 1, refused: [], differing: [] });
	});

	it('lists an item whose rebuild throws as refused, with the thrown message', () => {
		const report = gapsOf([item(0, 'x'), item(1, 'y')], (it) => {
			if (it.index === 1) throw new Error('no builder for y');
			return { rendered: it.source };
		});
		expect(report.refused).toEqual([{ file: 'a.rs', index: 1, message: 'no builder for y' }]);
		expect(report.equal).toBe(1);
	});

	it('lists an item whose rebuild answers a refusal as refused', () => {
		const report = gapsOf([item(0, 'x')], () => ({ refused: 'unbuildable kind' }));
		expect(report.refused).toEqual([{ file: 'a.rs', index: 0, message: 'unbuildable kind' }]);
	});

	it('lists a differing rust item with its first differing line', () => {
		const report = gapsOf([item(3, 'a\nb\nc')], () => ({ rendered: 'a\nB\nc' }));
		expect(report.differing).toEqual([{ file: 'a.rs', index: 3, line: 2, expected: 'b', actual: 'B' }]);
	});

	it('names the missing line when one side is shorter', () => {
		const report = gapsOf([item(0, 'a\nb')], () => ({ rendered: 'a' }));
		expect(report.differing).toEqual([{ file: 'a.rs', index: 0, line: 2, expected: 'b', actual: '' }]);
	});

	it('reconciles: items is equal plus refused plus differing', () => {
		const items = [item(0, 'a'), item(1, 'b'), item(2, 'c'), item(3, 'd', 'typescript', 'b.ts')];
		const report = gapsOf(items, (it) => {
			if (it.index === 1) throw new Error('nope');
			return { rendered: it.index === 2 ? 'C' : it.source };
		});
		expect(report.items).toBe(4);
		expect(report.items).toBe(report.equal + report.refused.length + report.differing.length);
	});
});
