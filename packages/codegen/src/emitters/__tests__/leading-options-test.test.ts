import { describe, expect, it } from 'vitest';
import { leadingOptionsSet, leadingOptionsSplit } from '../factories.ts';

describe('the options-first test', () => {
	const keys = ['delimiter', 'separator'];
	const builderTest = (source: string) => {
		const line = leadingOptionsSplit({ type: 'Options', keys }, 'items', 'Items', source)[0]!;
		return line.slice(line.indexOf('= ') + 2, -1);
	};

	const setter = (param: string): string =>
		leadingOptionsSet(
			{ type: 'Options', keys },
			(items) => `rebuild(${items})`,
			(items, given) => `rebuildWith(${items}, ${given('delimiter')}, ${given('separator')})`,
			param
		);

	it('is spelled alike in a builder and in a setter that takes options first', () => {
		expect(setter('vs')).toContain(`${builderTest('vs')} ? rebuildWith(`);
	});

	it('gives a setter each option by its name, to set in one build with the items after them', () => {
		expect(setter('v')).toContain('rebuildWith((restItems(v.slice(1)) as unknown as typeof v), (v[0] as unknown as Options).delimiter, (v[0] as unknown as Options).separator) : rebuild(restItems(v))');
	});

	it('is not written in a setter of a kind with no options', () => {
		expect(leadingOptionsSet(undefined, (items) => `rebuild(${items})`, () => 'rebuildWith()')).toBe('rebuild(restItems(vs))');
	});

	it('is written inline in a setter, not called', () => {
		expect(setter('v')).not.toContain('leadsWithOptions(');
	});
});
