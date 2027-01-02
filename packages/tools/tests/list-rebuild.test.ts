import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { languageByName } from '../src/languages.ts';

const SCRIPT = fileURLToPath(new URL('../../../scripts/ci/paired-refs/list-rebuild.mjs', import.meta.url));
const { rebuiltList } = (await import(SCRIPT)) as {
	rebuiltList(engine: object, shape: 'flat' | 'nested', size?: { items: number; steps: number }): Promise<{ items: number; steps: number; sha256: string; arenaChunkBytes?: number }>;
};

interface Name {
	$text(): string;
}

interface Item {
	name(): Name;
	body(): Body;
	readonly $with: { name(name: Name): Item; body(body: Body): Item };
}

interface Body {
	statements(): Item[];
	readonly $with: { statements(...items: Item[]): Body };
}

const identifier = (text: string): Name => ({ $text: () => text });

const built = (name: Name): Name => {
	if (typeof name !== 'object') throw new TypeError(`a setter takes a built node, not ${typeof name}`);
	return name;
};

const item = (name: Name, inner: Item[], drop: boolean): Item => {
	const made: Item = {
		name: () => name,
		body: () => body(inner, drop),
		$with: {
			name: (next) => (drop ? made : item(built(next), inner, drop)),
			body: (next) => (drop ? made : item(name, next.statements(), drop))
		}
	};
	return made;
};

const body = (items: Item[], drop: boolean): Body => ({ statements: () => items, $with: { statements: (...next) => body(next, drop) } });

const engineOf = (drop: boolean) => ({
	build: { identifier },
	parse: (source: string) =>
		body(
			source
				.split('\n')
				.filter(Boolean)
				.map((line) => item(identifier(/fn (\w+)\(\)/.exec(line)![1]!), [...line.matchAll(/fn (g\d+)\(\)/g)].map((inner) => item(identifier(inner[1]!), [], drop)), drop)),
			drop
		),
	release: () => undefined,
	render: (root: Body) => ({ toString: () => root.statements().map((each) => `${each.name().$text()}${each.body().statements().map((inner) => inner.name().$text()).join(',')}`).join('\n') })
});

describe('the list rebuild', () => {
	beforeAll(() => {
		(globalThis as { gc?: () => void }).gc ??= () => undefined;
	});

	it.each(['flat', 'nested'] as const)('leaves the names its %s rebuilds gave, and the same render for the same rebuilds', async (shape) => {
		const first = await rebuiltList(engineOf(false), shape);
		const again = await rebuiltList(engineOf(false), shape);
		expect(first.sha256).toBe(again.sha256);
		expect(first.arenaChunkBytes).toBeUndefined();
	});

	it.each(['flat', 'nested'] as const)('refuses an engine whose %s rebuilds do not take effect', async (shape) => {
		await expect(rebuiltList(engineOf(true), shape)).rejects.toThrow(/holds .*, not the names its rebuilds left/);
	});

	it.each(
		(['object', 'arena'] as const).flatMap((nodeStorage) => (['flat', 'nested'] as const).map((shape) => [shape, nodeStorage] as const))
	)('rebuilds a %s list on a real engine in %s storage', async (shape, nodeStorage) => {
		using engine = await createEngine(await languageByName('rust'), { nodeStorage });
		const { items, sha256 } = await rebuiltList(engine, shape, { items: 5, steps: 12 });
		expect(items).toBe(5);
		expect(sha256).toMatch(/^[0-9a-f]{64}$/);
	});
});
