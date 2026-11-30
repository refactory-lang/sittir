import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import python from '../src/index.ts';
import { coerceToExecStatement, coerceToString } from '../src/factories/coerce.ts';

type ParsedString = { stringStart(): unknown; contents(): readonly unknown[]; stringEnd(): unknown };
type Engine = {
	parse(source: string): { $query(): { $descendants: { ofType(kind: number): Iterable<unknown> } } };
	build: { string(input: object): unknown; stringContent(text: string): unknown };
};

const stringsOf = (engine: object, source: string): ParsedString[] => Array.from((engine as Engine).parse(source).$query().$descendants.ofType(python.kinds.String)) as ParsedString[];
const builtString = (engine: object): unknown => {
	const { build } = engine as Engine;
	return build.string({ contents: [build.stringContent('q')] });
};

describe.each(['object', 'arena'] as const)('a node a factory outside any engine builds around nodes of the rendering engine (%s storage)', (nodeStorage) => {
	it('renders a string of the parsed start, contents and end', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const [parsed] = stringsOf(engine, "x = r'a'\n");
		const built = coerceToString({ stringStart: parsed!.stringStart(), contents: parsed!.contents(), stringEnd: parsed!.stringEnd() } as never);
		expect(String(engine.render(built as never))).toBe("r'a'");
	});

	it('renders a string of the parsed start and end, with no contents', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const [parsed] = stringsOf(engine, "x = r'a'\n");
		const built = coerceToString({ stringStart: parsed!.stringStart(), contents: [], stringEnd: parsed!.stringEnd() } as never);
		expect(String(engine.render(built as never))).toBe("r''");
	});

	it('renders the parsed delimiters in the facet the contents they now hold take', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const [delimiters, contents] = stringsOf(engine, "a = 'p'\nb = \"q'r\"\n");
		const built = coerceToString({ stringStart: delimiters!.stringStart(), contents: contents!.contents(), stringEnd: delimiters!.stringEnd() } as never);
		expect(String(engine.render(built as never))).toBe("\"q'r\"");
	});

	it('renders an exec statement of a parsed string', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const [parsed] = stringsOf(engine, "x = r'a'\n");
		expect(String(engine.render(coerceToExecStatement({ code: parsed } as never) as never))).toBe("exec r'a'");
	});

	it('renders an exec statement of a string the engine built', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const code = builtString(engine);
		expect(String(engine.render(coerceToExecStatement({ code } as never) as never))).toBe(`exec ${String(engine.render(code as never))}`);
	});
});

describe('a node a factory outside any engine builds around nodes of another arena engine of its language', () => {
	it('is refused by name, for a node the other engine parsed and one it built', async () => {
		using parser = await createEngine(python, { nodeStorage: 'arena' });
		using renderer = await createEngine(python, { nodeStorage: 'arena' });
		const [parsed] = stringsOf(parser, "x = r'a'\n");
		expect(() => String(renderer.render(coerceToExecStatement({ code: parsed } as never) as never))).toThrow(/holds only nodes its own engine built or parsed, not a node of kind \d+ another engine parsed/);
		expect(() => String(renderer.render(coerceToExecStatement({ code: builtString(parser) } as never) as never))).toThrow(/holds only nodes its own engine built or parsed, not a node of kind \d+ another engine built/);
	});
});
