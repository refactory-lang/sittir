// The route of each node a query finds, on every grammar's corpus: the slot
// and the item the node stands at, and those of each holder on the way from
// the root, a holder no accessor hands out among them. The two storages give
// the same nodes the same routes. In each, the route is the one the node's
// own accessors give it, and a filter, a later batch or a start below the
// root changes none. The children of each node are the same in both, words
// among them. Every node the parser's tree holds is one a slot of its
// holder stores: a node without a route is a node object storage finds in that
// tree and the arena's records do not hold.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@semmetree/common';
import { isNode, nodeAddressOf, spanOf } from '@semmetree/common/utils';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import type { Arena } from '../../common/src/built-arena.ts';
import type { Held, ObjectLink, RouteStep } from '../../common/src/handle.ts';
import { linkOf } from '../../common/src/stored-slot.ts';
import { languageByName } from '../src/languages.ts';
import { loadCorpusEntries, loadStorageKindNameFromId } from '../src/validate/common.ts';
import { releaseTrackedEngines } from './helpers/track-engines.ts';

vi.mock('@semmetree/common', async (importOriginal) => (await import('./helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@semmetree/common')>()));
afterAll(releaseTrackedEngines);

const STORAGES = ['object', 'arena'] as const;
const NO_ROUTE = 'no route';

type Node = { readonly $type: number; readonly $with?: object } & Readonly<Record<string, unknown>>;
type Query = { readonly $children: Iterable<unknown>; readonly $descendants: Iterable<unknown> & { ofType(kind: number): Iterable<unknown> } };
type Root = Node & { readonly $tree?: { readonly arena?: Arena }; $query(): Query };

function stepsOf(node: Node, arena: Arena | undefined): readonly RouteStep[] | undefined {
	if (arena !== undefined) return arena.routeTo(node).steps;
	const steps: RouteStep[] = [];
	let link: ObjectLink | null = linkOf(node as unknown as Held);
	for (; link !== null && link.link !== null; link = link.link) steps.unshift(link);
	return link === null ? undefined : steps;
}

class Routes {
	readonly #arena: Arena | undefined;

	constructor(root: Root) {
		this.#arena = root.$tree?.arena;
	}

	of(node: Node): string {
		const steps = stepsOf(node, this.#arena)?.map(({ key, item }) => `${key}[${Math.max(item, 0)}]`);
		return `kind ${node.$type} at ${steps?.join(' ') ?? NO_ROUTE}`;
	}

	each(hits: Iterable<unknown>): string[] {
		return nodesIn(hits).map((hit) => this.of(hit));
	}

	byAccessors(root: Root): Map<string, string> {
		const routes = new Map<string, string>();
		const visit = (node: Node): void => {
			for (const name of Object.keys(node.$with ?? {})) {
				const accessor = node[name];
				if (typeof accessor !== 'function' || accessor.length !== 0) continue;
				const value: unknown = accessor.call(node);
				for (const child of nodesIn([value, ...(Array.isArray(value) ? value : [])])) {
					const address = addressOf(child);
					if (routes.has(address)) continue;
					routes.set(address, this.of(child));
					visit(child);
				}
			}
		};
		visit(root);
		return routes;
	}
}

const nodesIn = (values: Iterable<unknown>): Node[] => [...values].filter((value): value is Node => isNode(value));
const addressOf = (node: Node): string => JSON.stringify(nodeAddressOf(node as never));
const placeOf = (node: Node): string => `${node.$type} at ${JSON.stringify(spanOf(node as never))}`;

/** The children of `node`, a node by its kind and its place in the source and a word by its text. */
function childrenOf(node: Root): string {
	const children = node.$query === undefined ? [] : [...node.$query().$children];
	return `${placeOf(node)}: ${children.map((child) => (isNode(child) ? placeOf(child as Node) : JSON.stringify(child))).join(', ')}`;
}

describe.each(['rust', 'typescript', 'python', 'go', 'java', 'csharp', 'regex', 'scm'])('the routes a query gives the nodes of the %s corpus', (grammar) => {
	it(
		'are the ones their accessors give, the same in both storages',
		async () => {
			const language = await languageByName(grammar);
			const engines = await Promise.all(STORAGES.map((nodeStorage) => createEngine(language, { nodeStorage })));
			const differ = new Map<string, unknown>();
			const compared = { nodes: 0, byAccessors: 0, below: 0, children: 0 };
			const names = await loadStorageKindNameFromId(grammar);
			const unstoredIn = new Set<string | undefined>();
			for (const { name, source } of loadCorpusEntries(grammar)) {
				const children: string[][] = [];
				const lists = engines.map((engine, at) => {
					const root = engine.parse(source as never) as unknown as Root;
					const routes = new Routes(root);
					const hits = nodesIn(root.$query().$descendants);
					children[at] = [root, ...(hits as Root[])].map(childrenOf);
					const found = hits.map((hit) => routes.of(hit));
					const accessed = routes.byAccessors(root);
					let stored: Node | undefined;
					hits.forEach((hit, index) => {
						if (!found[index]!.endsWith(NO_ROUTE)) stored = hit;
						else unstoredIn.add(stored && names(stored.$type));
						const route = accessed.get(addressOf(hit));
						if (route === undefined) return;
						compared.byAccessors++;
						if (route !== found[index]) differ.set(`${STORAGES[at]} ${name} by accessors`, [found[index], route]);
					});
					const start = hits[hits.length >> 1] as Root | undefined;
					const kept = found.filter((route) => !route.endsWith(NO_ROUTE));
					if (start === undefined) return kept;
					const filtered = routes.each(root.$query().$descendants.ofType(start.$type));
					if (filtered.join('\n') !== found.filter((_, index) => hits[index]!.$type === start.$type).join('\n')) differ.set(`${STORAGES[at]} ${name} filtered`, filtered);
					if (start.$query === undefined) return kept;
					const below = routes.each(start.$query().$descendants);
					compared.below += below.length;
					const from = found.slice((hits.length >> 1) + 1, (hits.length >> 1) + 1 + below.length);
					if (below.join('\n') !== from.join('\n')) differ.set(`${STORAGES[at]} ${name} below ${start.$type}`, [below, from]);
					return kept;
				});
				compared.nodes += lists[0]!.length;
				compared.children += children[0]!.length;
				const listed = children[0]!.findIndex((list, index) => list !== children[1]![index]);
				if (listed >= 0) differ.set(`${name} by its children`, [children[0]![listed], children[1]![listed]]);
				const other = lists[0]!.findIndex((route, index) => route !== lists[1]![index]);
				if (lists[0]!.length !== lists[1]!.length || other >= 0) differ.set(`${name} in the two storages`, [lists[0]![other], lists[1]![other]]);
			}
			expect(Object.fromEntries(differ)).toEqual({});
			expect(Math.min(...Object.values(compared))).toBeGreaterThan(0);
			expect(compared.byAccessors).toBeGreaterThan(compared.nodes * 1.4);
			expect([...unstoredIn]).toEqual([]);
		},
		FULL_PIPELINE_TIMEOUT
	);
});
