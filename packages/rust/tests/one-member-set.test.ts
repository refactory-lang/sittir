import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const engines = {
	object: await sharedEngine(() => createEngine(rust, { nodeStorage: 'object' })),
	arena: await sharedEngine(() => createEngine(rust, { nodeStorage: 'arena' }))
};
type Engine = (typeof engines)['object'];
type Node = Record<string, unknown>;

const SOURCE = 'fn f<T>() where T: Copy + Clone {}\n';
const MEMBER_KEYS = ['bounded', 'bounds', '$render', 'toString', '$engine', '$equals'] as const;
const RECEIVED_KEYS = { $with: ['bounded', 'bounds'], $trivia: ['leading', 'trailing'] } as const;
const MULTIPLE_SLOT_KEYS = ['bounds', '$render', 'toString', '$engine', '$equals'] as const;
const LIST_KEYS = ['items', 'at', 'map', '$render', 'toString', '$engine', '$equals'] as const;
const LEAF_KEYS = ['$text', '$render', 'toString', '$engine', '$equals'] as const;

const read = (node: Node, accessor: string): Node => (node[accessor] as (this: Node) => Node).call(node);

function parsedNodeOf(rs: Engine, kind: number): Node {
	const node = rs.parse(SOURCE).$query().$descendants.ofType(kind).at(0);
	if (node === undefined || typeof node !== 'object') throw new Error(`expected a node of kind ${kind}`);
	return node as unknown as Node;
}

function builtBoundsOf(rs: Engine): Node {
	const b = rs.build;
	return b.traitBounds(b.identifier('Copy'), b.identifier('Clone')) as unknown as Node;
}

function builtNodeOf(rs: Engine): Node {
	return rs.build.wherePredicateTypeBound({ bounded: 'T', bounds: builtBoundsOf(rs) as never }) as unknown as Node;
}

function builtListOf(rs: Engine): Node {
	return rs.build.wherePredicates(builtNodeOf(rs) as never) as unknown as Node;
}

function expectSameMembers(label: string, parsed: Node, built: Node, keys: readonly string[]): void {
	for (const key of keys) {
		expect([label, key, typeof parsed[key]]).toEqual([label, key, 'function']);
		expect([label, key, parsed[key]]).toEqual([label, key, built[key]]);
	}
}

describe.each(Object.entries(engines) as [string, Engine][])('one member set per kind, %s storage', (_, rs) => {
	it('a parsed and a built node of one kind name the same member functions', () => {
		const parsed = parsedNodeOf(rs, rs.kinds.WherePredicateTypeBound);
		const built = builtNodeOf(rs);
		expectSameMembers('where_predicate_type_bound', parsed, built, MEMBER_KEYS);
		for (const [member, keys] of Object.entries(RECEIVED_KEYS)) {
			const [made, fromParse] = [built[member] as Node, parsed[member] as Node];
			for (const key of keys) expect([`${member}.${key}`, fromParse[key]]).toEqual([`${member}.${key}`, made[key]]);
		}
	});

	it('a parsed and a built node with a multiple slot name the same member functions', () => {
		expectSameMembers('trait_bounds', parsedNodeOf(rs, rs.kinds.TraitBounds), builtBoundsOf(rs), MULTIPLE_SLOT_KEYS);
	});

	it('a parsed and a built separated list name the same member functions', () => {
		expectSameMembers('where_predicates', parsedNodeOf(rs, rs.kinds.WherePredicates), builtListOf(rs), LIST_KEYS);
	});

	it('the shared members answer for each node', () => {
		const parsed = parsedNodeOf(rs, rs.kinds.WherePredicateTypeBound);
		const built = builtNodeOf(rs);
		expect([(parsed as { $render(): string }).$render(), (read(parsed, 'bounded') as { $render(): string }).$render()]).toEqual(['T: Copy + Clone', 'T']);
		expect([(built as { $render(): string }).$render(), (read(built, 'bounded') as { $render(): string }).$render()]).toEqual(['T: Copy + Clone', 'T']);
		expect((read(parsed, 'bounds') as unknown as readonly Node[]).map((bound) => (bound as { $render(): string }).$render())).toEqual(['Copy', 'Clone']);
		expect((read(built, 'bounds') as unknown as readonly Node[]).map((bound) => (bound as { $render(): string }).$render())).toEqual(['Copy', 'Clone']);
	});
});

describe('one member set per leaf kind, object storage', () => {
	it('a leaf read from a parsed holder and one read from a built holder name the same member functions', () => {
		const rs = engines.object;
		const parsed = read(parsedNodeOf(rs, rs.kinds.WherePredicateTypeBound), 'bounded');
		const built = read(builtNodeOf(rs), 'bounded');
		expect([parsed.$type, built.$type]).toEqual([built.$type, parsed.$type]);
		expectSameMembers('leaf', parsed, built, LEAF_KEYS);
		expect([(parsed as { $text(): string }).$text(), (built as { $text(): string }).$text()]).toEqual(['T', 'T']);
	});
});
