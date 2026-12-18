import { describe, expect, it } from 'vitest';
import { leadingOptionsSet, leadingOptionsSplit } from '../factories.ts';

describe('the options-first test', () => {
	const keys = ['delimiter', 'separator'];
	const builderTest = (source: string) => {
		const line = leadingOptionsSplit({ type: 'Options', keys }, 'items', 'Items', source)[0]!;
		return line.slice(line.indexOf('= ') + 2, -1);
	};

	it('is spelled alike in a builder and in a setter that takes options first', () => {
		const set = leadingOptionsSet(keys, (items) => `rebuild(${items})`, 'vs');
		expect(set).toContain(`${builderTest('vs')} ? withOptions(`);
	});

	it('is written inline in a setter, not called', () => {
		expect(leadingOptionsSet(keys, (items) => `rebuild(${items})`, 'v')).not.toContain('leadsWithOptions(');
	});
});
