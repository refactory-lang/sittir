import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import python from '../src/index.ts';
import { coerceToString } from '../src/factories/coerce.ts';

describe.each(['object', 'arena'] as const)('a nested string_start config takes its quote, %s storage', (nodeStorage) => {
	const engine = createEngine(python, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it("renders '' for string_start: { quote: \"'\" }, the same as the bag form", async () => {
		const py = await engine;
		const nested = coerceToString({ stringStart: { quote: "'" }, contents: [] } as never);
		const bag = coerceToString({ contents: [] } as never, { quote: "'" } as never);
		expect(String(await py.render(nested))).toBe("''");
		expect(String(await py.render(bag))).toBe("''");
	});
});
