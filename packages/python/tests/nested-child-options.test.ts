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

describe.each(['object', 'arena'] as const)('a nested config tagged with its kind id takes its options, %s storage', (nodeStorage) => {
	const engine = createEngine(python, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('accepts the stamped id of string_start as the tag, and renders its quote', async () => {
		const py = await engine;
		expect(py.kinds.StringStart).toBe(124);
		const tagged = coerceToString({ stringStart: { $type: 124, quote: "'" }, contents: [] } as never);
		expect(String(await py.render(tagged))).toBe("''");
	});

	it('gives a tagged comprehension clause its trailing comma', async () => {
		const py = await engine;
		const built = py.build.listComprehension({
			body: py.kinds.Expression,
			clauses: {
				contents: [{ $type: py.kinds.ForInClause, left: py.kinds.Pattern, rights: [py.kinds.Expression], trailingComma: py.kinds.Comma }]
			}
		} as never) as unknown as { clauses(): readonly { trailingComma(): unknown }[] };
		expect(built.clauses()[0]!.trailingComma()).toBe(py.kinds.Comma);
	});
});

describe.each(['object', 'arena'] as const)('an option split keeps the slots the config inherits, %s storage', (nodeStorage) => {
	const engine = createEngine(python, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it("renders r'' for a string_start whose prefix is a getter and whose quote is its own", async () => {
		const py = await engine;
		const start = Object.defineProperty({ quote: "'" }, 'prefix', { get: () => 'r', enumerable: false });
		const built = coerceToString({ stringStart: start, contents: [] } as never);
		expect(String(await py.render(built))).toBe("r''");
	});
});

