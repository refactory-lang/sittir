import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import { PLAIN_KINDS, toDetachedNodeData } from '@semmetree/common/utils';
import python from '../src/index.ts';
import * as coercers from '../src/factories/coerce.ts';

const scoped = (engine: object) => scopeBuilders(engine, { ...coercers });

type ParsedString = { stringStart(): unknown; contents(): readonly unknown[]; stringEnd(): unknown };
type Engine = {
	parse(source: string): { $query(): { $descendants: { ofType(kind: number): Iterable<unknown> } } };
	build: { string(input: object): ParsedString; stringContent(text: string): unknown };
	render(node: unknown): unknown;
};

const stringsOf = (engine: object, source: string): ParsedString[] => Array.from((engine as Engine).parse(source).$query().$descendants.ofType(python.kinds.String)) as ParsedString[];
const builtString = (engine: object): unknown => {
	const { build } = engine as Engine;
	return build.string({ contents: [build.stringContent('q')] });
};

describe.each(['object', 'arena'] as const)('a node a loose builder of an engine builds around its nodes (%s storage)', (nodeStorage) => {
	it('renders a string of the parsed start, contents and end', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const [parsed] = stringsOf(engine, "x = r'a'\n");
		const built = scoped(engine).coerceToString({ stringStart: parsed!.stringStart(), contents: parsed!.contents(), stringEnd: parsed!.stringEnd() } as never);
		expect(String(engine.render(built as never))).toBe("r'a'");
	});

	it('renders a string of the parsed start and end, with no contents', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const [parsed] = stringsOf(engine, "x = r'a'\n");
		const built = scoped(engine).coerceToString({ stringStart: parsed!.stringStart(), contents: [], stringEnd: parsed!.stringEnd() } as never);
		expect(String(engine.render(built as never))).toBe("r''");
	});

	it('renders the parsed delimiters in the facet the contents they now hold take', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const [delimiters, contents] = stringsOf(engine, "a = 'p'\nb = \"q'r\"\n");
		const built = scoped(engine).coerceToString({ stringStart: delimiters!.stringStart(), contents: contents!.contents(), stringEnd: delimiters!.stringEnd() } as never);
		expect(String(engine.render(built as never))).toBe("\"q'r\"");
	});

	it('renders an exec statement of a parsed string', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const [parsed] = stringsOf(engine, "x = r'a'\n");
		expect(String(engine.render(scoped(engine).coerceToExecStatement({ code: parsed } as never) as never))).toBe("exec r'a'");
	});

	it('renders an exec statement of a string the engine built', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const code = builtString(engine);
		expect(String(engine.render(scoped(engine).coerceToExecStatement({ code } as never) as never))).toBe(`exec ${String(engine.render(code as never))}`);
	});

	it('refuses an interpolation between delimiters the engine built with no prefix, as a build of the engine does', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const { build, render } = engine as Engine;
		const [interpolated] = stringsOf(engine, "x = f'{y}'\n");
		const delimiters = build.string({ contents: [] });
		const parts = { stringStart: delimiters.stringStart(), contents: interpolated!.contents(), stringEnd: delimiters.stringEnd() };
		expect(() => String(render.call(engine, build.string(parts)))).toThrow(/its interpolation is no part of it under no prefix/);
		expect(() => String(engine.render(scoped(engine).coerceToString(parts as never) as never))).toThrow(/its interpolation is no part of it under no prefix/);
	});

	it('detaches a string the engine built without naming it by its address in the engine', async () => {
		using engine = await createEngine(python, { nodeStorage });
		const detached = toDetachedNodeData(scoped(engine).coerceToExecStatement({ code: builtString(engine) } as never) as never, PLAIN_KINDS) as unknown as { _code: Record<string, unknown> };
		expect(detached._code).not.toHaveProperty('$node');
	});
});

describe('a node a loose builder of an arena engine builds around nodes of another', () => {
	it('is refused by name, for a node the other engine parsed and one it built', async () => {
		using parser = await createEngine(python, { nodeStorage: 'arena' });
		using renderer = await createEngine(python, { nodeStorage: 'arena' });
		const [parsed] = stringsOf(parser, "x = r'a'\n");
		expect(() => String(renderer.render(scoped(renderer).coerceToExecStatement({ code: parsed } as never) as never))).toThrow(/holds only nodes its own engine built or parsed, and the node of kind \d+ belongs to another engine/);
		expect(() => String(renderer.render(scoped(renderer).coerceToExecStatement({ code: builtString(parser) } as never) as never))).toThrow(/holds only nodes its own engine built or parsed, and the node of kind \d+ belongs to another engine/);
	});
});
