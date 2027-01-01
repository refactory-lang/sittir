import { createEngine } from '@semmetree/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';

const GRAMMARS = ['python', 'rust', 'typescript', 'go', 'java', 'csharp', 'scm', 'regex'] as const;

type Node = Record<string, unknown> & { readonly $type: number; readonly $with?: Record<string, unknown> };
type Root = Node & { readonly $query: () => { readonly $descendants: Iterable<Node> } };
type Builder = (...input: unknown[]) => unknown;
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).$type === 'number';
const read = (node: Node, key: string): unknown => (node[key] as () => unknown)();
const slotsOf = (node: Node): readonly string[] => Object.keys(node.$with ?? {}).filter((key) => typeof node[key] === 'function');

interface List {
	readonly node: Node;
	readonly key: string;
	readonly items: readonly unknown[];
}

interface Held {
	readonly holder: Node;
	readonly slot: string;
	readonly list: List;
}

function listOf(node: Node): List | undefined {
	const [key, ...more] = slotsOf(node);
	const items = key === undefined || more.length > 0 ? undefined : read(node, key);
	return Array.isArray(items) && items.length > 0 ? { node, key: key!, items } : undefined;
}

function collect(roots: readonly Root[]): { readonly lists: readonly List[]; readonly held: readonly Held[] } {
	const lists = new Map<number, List>();
	const held = new Map<string, Held>();
	const visit = (value: unknown): void => {
		if (Array.isArray(value)) return value.forEach(visit);
		if (!isNode(value)) return;
		for (const slot of slotsOf(value)) {
			const given = read(value, slot);
			const list = isNode(given) ? listOf(given) : undefined;
			if (list !== undefined && !held.has(`${value.$type}.${slot}.${list.node.$type}`)) held.set(`${value.$type}.${slot}.${list.node.$type}`, { holder: value, slot, list });
			visit(given);
		}
	};
	for (const root of roots) {
		visit(root);
		for (const node of root.$query().$descendants) {
			const own = lists.has(node.$type) ? undefined : listOf(node);
			if (own !== undefined) lists.set(node.$type, own);
		}
	}
	return { lists: [...lists.values()], held: [...held.values()] };
}

describe.each(GRAMMARS)("a config of a list, given its items under the list's key (%s)", (grammar) => {
	it.each(['object', 'arena'] as const)('builds what the items build, by the list\'s own builder and in a slot (%s storage)', async (nodeStorage) => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builderOf = (node: Node): Builder | undefined => {
			const name = names.get(node.$type);
			return name === undefined ? undefined : (engine.build as unknown as Record<string, Builder | undefined>)[name[0]!.toLowerCase() + name.slice(1)];
		};
		const outcome = (build: () => unknown): string => {
			try {
				return String(engine.render(build() as never));
			} catch (error) {
				return `refused: ${(error as Error).message.split('\n')[0]!.slice(0, 120)}`;
			}
		};
		const buildsKind = (kind: number, build: () => unknown): boolean => {
			try {
				return (build() as Node).$type === kind;
			} catch {
				return false;
			}
		};
		const { lists, held } = collect(loadCorpusEntries(grammar).map((entry) => engine.parse(entry.source) as unknown as Root));
		const differing: string[] = [];
		const compare = (what: string, expected: string, given: () => unknown): void => {
			const got = outcome(given);
			if (got !== expected) differing.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(expected)}`);
		};
		let checked = 0;
		for (const { node, key, items } of lists) {
			const build = builderOf(node);
			if (build === undefined || !buildsKind(node.$type, () => build(...items))) continue;
			const expected = outcome(() => build(...items));
			checked++;
			const name = names.get(node.$type)!;
			compare(`${name} with its tag`, expected, () => build({ $type: node.$type, [key]: items }));
			compare(`${name} with no tag`, expected, () => build({ [key]: items }));
			compare(`${name} of one item`, outcome(() => build(items[0])), () => build({ $type: node.$type, [key]: items[0] }));
		}
		for (const { holder, slot, list } of held) {
			const build = builderOf(holder);
			const buildList = builderOf(list.node);
			if (build === undefined || buildList === undefined || !buildsKind(list.node.$type, () => buildList(...list.items))) continue;
			const config = Object.fromEntries(slotsOf(holder).flatMap((key) => (read(holder, key) === undefined ? [] : [[key, read(holder, key)]])));
			const expected = outcome(() => build({ ...config, [slot]: buildList(...list.items) }));
			if (expected.startsWith('refused')) continue;
			checked++;
			compare(`${names.get(holder.$type)}.${slot} given ${names.get(list.node.$type)}`, expected, () => build({ ...config, [slot]: { $type: list.node.$type, [list.key]: list.items } }));
		}
		expect(checked).toBeGreaterThan(0);
		expect(differing).toEqual([]);
	}, 120_000);
});
