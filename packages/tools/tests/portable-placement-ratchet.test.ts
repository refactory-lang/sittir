import { describe, expect, it } from 'vitest';
import { readPortableReadTable } from '@semmetree/codegen/grammars';

const PLACED_CEILING = {
	python: { within: 0, up: 0 },
	rust: { within: 0, up: 0 },
	typescript: { within: 0, up: 0 }
};

const placed = (grammar: keyof typeof PLACED_CEILING) => {
	const entries = Object.values(readPortableReadTable(grammar)!.entries).flat();
	return {
		within: entries.filter((entry) => entry.within.length > 0).length,
		up: entries.flatMap((entry) => entry.test).filter((condition) => condition.up > 0).length
	};
};

describe('placement-dependent read entries', () => {
	it('hold at their ceiling, which only shrinks: each answers once it is restated as a kind of its own', () => {
		expect({ python: placed('python'), rust: placed('rust'), typescript: placed('typescript') }).toEqual(PLACED_CEILING);
	});
});
