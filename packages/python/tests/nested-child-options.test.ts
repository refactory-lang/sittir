import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import python from '../src/index.ts';
import { coerceToExecStatement, coerceToString } from '../src/factories/coerce.ts';

describe.each(['object', 'arena'] as const)('a nested string_start config takes its quote, %s storage', (nodeStorage) => {
	const engine = createEngine(python, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it("renders '' for string_start: { quote: \"'\" }, the same as the bag form", async () => {
		const py = await engine;
		const nested = coerceToString({ stringStart: { $options: { quote: "'" } }, contents: [] } as never);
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
		const tagged = coerceToString({ stringStart: { $type: 124, $options: { quote: "'" } }, contents: [] } as never);
		expect(String(await py.render(tagged))).toBe("''");
	});

	it('gives a tagged comprehension clause its trailing comma', async () => {
		const py = await engine;
		const built = py.build.listComprehension({
			body: py.kinds.Expression,
			clauses: {
				contents: [{ $type: py.kinds.ForInClause, left: py.kinds.Pattern, rights: [py.kinds.Expression], $options: { trailingComma: py.kinds.Comma } }]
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
		const start = Object.defineProperty({ $options: { quote: "'" } }, 'prefix', { get: () => 'r', enumerable: false });
		const built = coerceToString({ stringStart: start, contents: [] } as never);
		expect(String(await py.render(built))).toBe("r''");
	});
});

describe.each(['object', 'arena'] as const)('a tag split keeps the slots the config inherits, %s storage', (nodeStorage) => {
	const engine = createEngine(python, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it("renders r'' for a tagged string_start whose prefix is a non-enumerable getter", async () => {
		const py = await engine;
		const start = Object.defineProperty({ $type: 124, $options: { quote: "'" } }, 'prefix', { get: () => 'r', enumerable: false });
		const built = coerceToString({ stringStart: start, contents: [] } as never);
		expect(String(await py.render(built))).toBe("r''");
	});

});

describe('a tagged config built from nodes read out of a parse, object storage', () => {
	const engine = createEngine(python, { nodeStorage: 'object' });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('builds a tagged string from nodes read out of a parse the same as the untagged config', async () => {
		const py = await engine;
		const tree = (await py.parse("x = r'a'\n")) as unknown as { root?: unknown };
		const find = (node: unknown, depth = 0): Record<string, () => unknown> | undefined => {
			if (typeof node !== 'object' || node === null || depth > 7) return undefined;
			const read = node as Record<string, unknown> & { $type?: unknown };
			if (read.$type === py.kinds.String) return read as Record<string, () => unknown>;
			for (const key of Object.keys(read)) {
				if (key.startsWith('$') || key.startsWith('_') || key === 'toString' || key === 'toJSON') continue;
				const accessor = read[key];
				if (typeof accessor !== 'function') continue;
				let value: unknown;
				try {
					value = (accessor as () => unknown).call(read);
				} catch {
					continue;
				}
				for (const child of Array.isArray(value) ? value : value ? [value] : []) {
					const found = find(child, depth + 1);
					if (found !== undefined) return found;
				}
			}
			return undefined;
		};
		const parsed = find(tree.root ?? tree);
		expect(parsed).toBeDefined();
		const slots = { stringStart: parsed!['stringStart']!(), contents: parsed!['contents']!(), stringEnd: parsed!['stringEnd']!() };
		const untagged = String(await py.render(coerceToExecStatement({ code: slots } as never)));
		const tagged = String(await py.render(coerceToExecStatement({ code: { $type: py.kinds.String, ...slots } } as never)));
		expect(untagged).toBe("exec r'a'");
		expect(tagged).toBe(untagged);
	});
});

describe.each(['object', 'arena'] as const)('a lexed config without its options uses their defaults, %s storage', (nodeStorage) => {
	const engine = createEngine(python, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it.each([
		['the option omitted', { prefix: 'r' }],
		['the option undefined', { prefix: 'r', $options: { quote: undefined } }],
		['no keys at all', {}]
	] as const)('builds a string_start with %s', async (_label, stringStart) => {
		const py = await engine;
		const built = coerceToString({ stringStart, contents: [] } as never);
		const expected = _label === 'no keys at all' ? '""' : 'r""';
		expect(String(await py.render(built))).toBe(expected);
	});
});

