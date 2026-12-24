import { describe, expect, it } from 'vitest';
import { run } from '../inspect/grammar-diagnostics.ts';

describe('the diagnostics command on a grammar whose witness is judged by its text', () => {
	it('loads the parsers the witness is judged by, and passes', async () => {
		expect(await run({ grammar: 'go' })).toBe(0);
	}, 120_000);
});
