import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { Delimiter } from '@semmetree/common/utils';
import rust from '../src/index.ts';

interface List extends Iterable<unknown> {
	readonly $with: { items(...items: unknown[]): List; delimiter(value: unknown): List };
	$render(): string;
}

interface Holder {
	readonly $with: { elements(list: unknown): { $render(): string } };
}

interface Engine {
	parse(source: string): object;
	release(node: object): void;
	readonly kinds: { readonly ArgumentsElements: number; readonly Arguments: number };
	readonly build: { identifier(text: string): unknown; argumentsElements(...items: unknown[]): unknown };
}

const TRAILING_DEFAULT = { argumentsElements: { item: { delimiter: Delimiter.Trailing } } };

const first = <T>(root: object, kind: number): T => (root as any).$query().$descendants.ofType(kind).at(0);

const parsed = (engine: Engine, source: string) => {
	const root = engine.parse(source);
	return { root, list: first<List>(root, engine.kinds.ArgumentsElements), holder: first<Holder>(root, engine.kinds.Arguments) };
};

describe.each(['object', 'arena'] as const)("a list's trailing choice (%s storage)", (nodeStorage) => {
	it('a list keeps its choice through two rebuilds, for a separator and against one over a trailing default', async () => {
		using plain = await createEngine(rust, { nodeStorage });
		const engine = plain as unknown as Engine;
		const z = () => engine.build.identifier('z');
		expect(parsed(engine, 'fn m() { f(a, b,); }\n').list.$with.items(z(), z()).$with.items(z()).$render()).toBe('z,');
		using trailing = await createEngine(rust, { nodeStorage, render: TRAILING_DEFAULT });
		const other = trailing as unknown as Engine;
		const { list } = parsed(other, 'fn m() { f(a, b); }\n');
		expect(list.$with.items(...list).$with.items(other.build.identifier('z')).$render()).toBe('z');
	});

	it('a rebuilt list keeps its choice after the file it was read from is released', async () => {
		using plain = await createEngine(rust, { nodeStorage });
		const engine = plain as unknown as Engine;
		const { root, list } = parsed(engine, 'fn m() { f(a, b,); }\n');
		const rebuilt = list.$with.items(engine.build.identifier('z'));
		const takenBack = list.$with.delimiter(undefined).$with.items(engine.build.identifier('z'));
		engine.release(root);
		expect([rebuilt.$render(), takenBack.$render()]).toEqual(['z,', 'z,']);
	});

	it('a rebuilt list keeps its choice in another tree, also once its own is released', async () => {
		using plain = await createEngine(rust, { nodeStorage });
		const engine = plain as unknown as Engine;
		const { root, list } = parsed(engine, 'fn m() { f(a, b,); }\n');
		const rebuilt = list.$with.items(engine.build.identifier('z'));
		const placed = parsed(engine, 'fn n() { g(c); }\n').holder.$with.elements(rebuilt);
		expect(placed.$render()).toBe('(z,)');
		engine.release(root);
		expect(placed.$render()).toBe('(z,)');
	});

	it('an explicit delimiters setting wins over the choice, and the choice comes back once the setting is taken back', async () => {
		using plain = await createEngine(rust, { nodeStorage });
		const engine = plain as unknown as Engine;
		const z = () => engine.build.identifier('z');
		const withTrailing = parsed(engine, 'fn m() { f(a, b,); }\n').list;
		const withNone = parsed(engine, 'fn m() { f(a, b); }\n').list;
		expect(withTrailing.$with.delimiter(Delimiter.None).$with.items(z()).$render()).toBe('z');
		expect(withNone.$with.delimiter(Delimiter.Trailing).$with.items(z()).$render()).toBe('z,');
		expect(withTrailing.$with.delimiter(Delimiter.None).$with.delimiter(undefined).$with.items(z()).$render()).toBe('z,');
	});

	it("a list that made no choice takes its grammar's default", async () => {
		using plain = await createEngine(rust, { nodeStorage });
		const engine = plain as unknown as Engine;
		expect((engine.build.argumentsElements(engine.build.identifier('z')) as List).$render()).toBe('z');
		using trailing = await createEngine(rust, { nodeStorage, render: TRAILING_DEFAULT });
		const other = trailing as unknown as Engine;
		expect((other.build.argumentsElements(other.build.identifier('z')) as List).$render()).toBe('z,');
	});

	it('a list put in whole where a list with a trailing separator stood decides its own last separator', async () => {
		using plain = await createEngine(rust, { nodeStorage });
		const engine = plain as unknown as Engine;
		const source = 'fn m() { f(a, b,); }\n';
		const fromParsedItems = parsed(engine, source);
		expect(fromParsedItems.holder.$with.elements(engine.build.argumentsElements(...fromParsedItems.list)).$render()).toBe('(a, b)');
		expect(parsed(engine, source).holder.$with.elements(engine.build.argumentsElements(engine.build.identifier('z'))).$render()).toBe('(z)');
		const edited = parsed(engine, 'fn n() { g(x, y,); }\n').list.$with.items(engine.build.identifier('x'));
		expect(parsed(engine, 'fn m() { f(a, b); }\n').holder.$with.elements(edited).$render()).toBe('(x,)');
	});
});
