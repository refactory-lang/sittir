import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { PLAIN_KINDS, readStored, toDetachedNodeData } from '@semmetree/common/utils';
import python from '../src/index.ts';

type Engine = {
	parse(source: string): { $query(): { $descendants: { ofType(kind: number): Iterable<unknown> } } };
	build: { string(input: object): unknown; stringContent(text: string): unknown; execStatement(input: object): unknown };
	render(node: unknown): unknown;
};

type Storage = 'object' | 'arena';

const SOURCE = "def f(x):\n    return x + r'a'  # c\n";

async function detachedIn(nodeStorage: Storage, tree: (engine: Engine) => unknown): Promise<unknown> {
	using engine = await createEngine(python, { nodeStorage });
	return toDetachedNodeData(tree(engine as unknown as Engine) as never, PLAIN_KINDS);
}

const stringOf = (engine: Engine, text: string): unknown => Array.from(engine.parse(`x = ${text}\n`).$query().$descendants.ofType(python.kinds.String))[0];

/** The string `text` parses to, detached, then rendered by the engine that parsed it. */
async function detachedRender(nodeStorage: Storage, text: string): Promise<string> {
	using engine = await createEngine(python, { nodeStorage });
	const typed = engine as unknown as Engine;
	return String(typed.render(toDetachedNodeData(stringOf(typed, text) as never, PLAIN_KINDS)));
}

const COORDINATE_KEYS = ['$treeHandle', '$node', '$end', '$site'];

/** The paths under `value`, outside its layout, of every value that names a node by a coordinate. */
function coordinatesIn(value: unknown, path = ''): string[] {
	if (Array.isArray(value)) return value.flatMap((entry, index) => coordinatesIn(entry, `${path}[${index}]`));
	if (value === null || typeof value !== 'object') return [];
	const own = COORDINATE_KEYS.some((key) => key in value) ? [path] : [];
	return [...own, ...Object.entries(value).flatMap(([key, held]) => (key === '$_layout' ? [] : coordinatesIn(held, `${path}.${key}`)))];
}

const SPELLED = ["R'a'", "UR'a'", "fR'a'"];

describe('detached node data is the same in both storages', () => {
	it('for a tree the engine parsed', async () => {
		const tree = (engine: Engine): unknown => engine.parse(SOURCE);
		expect(await detachedIn('arena', tree)).toEqual(await detachedIn('object', tree));
	});

	it('for a tree the engine built', async () => {
		const tree = ({ build }: Engine): unknown => build.execStatement({ code: build.string({ contents: [build.stringContent('q')] }) });
		expect(await detachedIn('arena', tree)).toEqual(await detachedIn('object', tree));
	});

	it.each(SPELLED)('for a string spelled %s', async (text) => {
		const tree = (engine: Engine): unknown => stringOf(engine, text);
		expect(await detachedIn('arena', tree)).toEqual(await detachedIn('object', tree));
	});

	it('names no node by a coordinate, in object storage', async () => {
		expect(coordinatesIn(await detachedIn('object', (engine) => engine.parse(SOURCE)))).toEqual([]);
	});
});

describe.each(['object', 'arena'] as const)('detached node data keeps what a slot stores (%s storage)', (nodeStorage) => {
	it.each(SPELLED)('renders a string spelled %s in its own spelling', async (text) => {
		expect(await detachedRender(nodeStorage, text)).toBe(text);
	});
});

describe('a stored read of a record', () => {
	it('reads a spelled slot as stored, and leaves the cached spelled read as it was', async () => {
		using engine = await createEngine(python, { nodeStorage: 'arena' });
		const start = (stringOf(engine as unknown as Engine, "R'a'") as { stringStart(): { prefix(): unknown; readonly $cache?: Record<number, unknown> } }).stringStart();
		expect(start.prefix()).toBe('r');
		expect(readStored(() => start.prefix())).toBe('R');
		expect(start.prefix()).toBe('r');
		const cached = Object.values(start.$cache ?? {});
		expect(cached).toContain('r');
		expect(cached).not.toContain('R');
	});
});
