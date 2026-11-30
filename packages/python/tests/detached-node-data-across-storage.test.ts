import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { PLAIN_KINDS, toDetachedNodeData } from '@sittir/common/utils';
import python from '../src/index.ts';

type Engine = {
	parse(source: string): unknown;
	build: { string(input: object): unknown; stringContent(text: string): unknown; execStatement(input: object): unknown };
};

const SOURCE = "def f(x):\n    return x + r'a'  # c\n";

async function detachedIn(nodeStorage: 'object' | 'arena', tree: (engine: Engine) => unknown): Promise<unknown> {
	using engine = await createEngine(python, { nodeStorage });
	return toDetachedNodeData(tree(engine as unknown as Engine) as never, PLAIN_KINDS);
}

const COORDINATE_KEYS = ['$treeHandle', '$node', '$end', '$site'];

/** The paths under `value`, outside its layout, of every value that names a node by a coordinate. */
function coordinatesIn(value: unknown, path = ''): string[] {
	if (Array.isArray(value)) return value.flatMap((entry, index) => coordinatesIn(entry, `${path}[${index}]`));
	if (value === null || typeof value !== 'object') return [];
	const own = COORDINATE_KEYS.some((key) => key in value) ? [path] : [];
	return [...own, ...Object.entries(value).flatMap(([key, held]) => (key === '$_layout' ? [] : coordinatesIn(held, `${path}.${key}`)))];
}

describe('detached node data is the same in both storages', () => {
	it('for a tree the engine parsed', async () => {
		const tree = (engine: Engine): unknown => engine.parse(SOURCE);
		expect(await detachedIn('arena', tree)).toEqual(await detachedIn('object', tree));
	});

	it('for a tree the engine built', async () => {
		const tree = ({ build }: Engine): unknown => build.execStatement({ code: build.string({ contents: [build.stringContent('q')] }) });
		expect(await detachedIn('arena', tree)).toEqual(await detachedIn('object', tree));
	});

	it('names no node by a coordinate, in object storage', async () => {
		expect(coordinatesIn(await detachedIn('object', (engine) => engine.parse(SOURCE)))).toEqual([]);
	});
});
