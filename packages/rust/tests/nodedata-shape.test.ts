/**
 * UntypedNode surface shape verification.
 *
 * Verifies the de-hoisted storage contract, non-enumerable accessor functions,
 * Object.freeze, $with immutability, the JSON refusal, and unified factory/wrap
 * surface (SC-001 through SC-008, FR-001 through FR-004).
 *
 * Uses the rust grammar as a concrete example.
 *
 * `it.fails` cases: the freeze contract and $with non-enumerability are
 * not yet wired into generated factory output (the one-time scaffolding
 * helpers for them were deleted as dead code — zero callers; the wiring,
 * when it lands, is emitted per-kind). Accessors are members of the node
 * literal the emitters write. The remaining
 * `it.fails` cases assert the target contract and are expected to fail
 * until the wiring lands; `it.fails` flags loudly (test failure) if one
 * unexpectedly starts passing, which is the signal that its slice has
 * shipped and the case should convert back to a plain `it`.
 */

import { describe, it, expect } from 'vitest';
import rust from '../src/index.ts';
import { createEngine, Source, sourceOf } from '@sittir/common';
import { HANDLE } from '@sittir/common/utils';
import { dataOf } from '../../common/src/handle.ts';

const rs = await createEngine(rust, { nodeStorage: 'object' });
const verifying = await createEngine(rust, { verifyStructure: 'runtime', nodeStorage: 'object' });

// ---------- helpers ----------

/** True if `key` is a non-enumerable own property. */
function isNonEnumerable(obj: object, key: string): boolean {
	const desc = Object.getOwnPropertyDescriptor(obj, key);
	return desc !== undefined && !desc.enumerable;
}

// A minimal block with no statements.
const minimalBlock = rs.build.block({ statements: [] });

// ---------- factory shape ----------

describe('Factory shape — branch node', () => {
	// functionItem requires typed Identifier | Metavariable for name, Parameters for
	// parameters, and Block for body. Cast config to `any` — we are testing the runtime
	// _-storage shape, not input type validation.
	const node = rs.build.functionItem({
		name: 'my_fn',
		parameters: [],
		body: minimalBlock
	} as any);

	it('FR-001: $fields wrapper is absent — no $fields key on node', () => {
		expect(Object.prototype.hasOwnProperty.call(node, '$fields')).toBe(false);
		expect((node as unknown as Record<string, unknown>)['$fields']).toBeUndefined();
	});

	it("FR-001: named field is stored under the _<name> prefix of the node's data (a leaf's data, not the raw config value)", () => {
		// A loose string config value ('my_fn') is coerced into a leaf before
		// storage for the `_name` child slot exercised here (matches its typed
		// accessor signature, `identifier(): Identifier`, never
		// `identifier(): string`). This is NOT a blanket claim about every
		// `_<name>` slot — auto-stamped kind-enum slots (e.g. python's `_type`)
		// legitimately store a primitive numeric `TSKindId`, not a node's data.
		expect((dataOf(node) as Record<string, unknown>)['_name']).toMatchObject({ $type: rs.kinds.Identifier, $text: 'my_fn' });
	});

	it('FR-002: accessor function is an enumerable own member of the node', () => {
		const descriptor = Object.getOwnPropertyDescriptor(node, 'name');
		expect(descriptor?.enumerable).toBe(true);
		expect(typeof descriptor?.value).toBe('function');
	});

	it('FR-002: accessor function returns the stored value', () => {
		const rec = node as unknown as Record<string, unknown>;
		const accessor = rec['name'] as () => unknown;
		expect(typeof accessor).toBe('function');
		const value = accessor.call(node) as { $text(): string };
		expect(value.$text()).toBe('my_fn');
	});

	it('SC-004: Object.keys() lists the $-metadata and the readers of the node, and none of its storage', () => {
		const keys = Object.keys(node);
		// A reader is an enumerable member
		expect(keys).toContain('name');
		expect(keys).toEqual(expect.arrayContaining(['$render', 'toJSON', '$trivia', '$with']));
		// $type is present; provenance is read by sourceOf, and a node has no $source member
		expect(keys).toContain('$type');
		expect('$source' in node).toBe(false);
		// _name is in the node's data
		expect(keys.filter((key) => key.startsWith('_'))).toEqual([]);
		// $fields is NOT present (FR-001)
		expect(keys).not.toContain('$fields');
	});

	it('SC-004: sourceOf gives a read node, the read child its $with rebuild keeps and a spread copy Ts, the rebuild Factory, and none has a $source member', () => {
		const file = rs.parse('fn f() {}\n');
		const rebuilt = file.$with.statements(...file.statements());
		expect(sourceOf(rebuilt)).toBe(Source.Factory);
		expect('$source' in rebuilt).toBe(false);
		for (const read of [file, file.statements()[0], rebuilt.statements()[0], { ...file }]) {
			if (typeof read !== 'object') throw new Error('`fn f() {}` reads a function item');
			expect(sourceOf(read)).toBe(Source.Ts);
			expect('$source' in read).toBe(false);
		}
	});

	it('SC-004: sourceOf gives a built node, its $with rebuild and a spread copy Factory, and none has a $source member', () => {
		const built = rs.build.block({ statements: [] });
		const rebuilt = built.$with.statements(rs.build.expressionStatement(rs.build.identifier('a')));
		for (const node of [built, rebuilt, { ...built }]) {
			expect(sourceOf(node)).toBe(Source.Factory);
			expect('$source' in node).toBe(false);
		}
	});

	it('SC-004: sourceOf gives no provenance for a config or a string-key copy', () => {
		const built = rs.build.block({ statements: [] });
		expect(sourceOf({ $type: rs.kinds.Block, statements: [] })).toBeUndefined();
		expect(sourceOf(Object.fromEntries(Object.entries(built)))).toBeUndefined();
	});

	// CONFIRMED DEFERRED (not a stale assertion or regression): the freeze
	// contract is not yet wired into generated factory output, and no shared
	// freeze helper exists any more (deleted as dead scaffolding). Left
	// failing on purpose until per-kind freeze wiring ships.
	it.fails('Object.isFrozen() returns true (freeze contract)', () => {
		expect(Object.isFrozen(node)).toBe(true);
	});

	it('$type holds numeric TSKindId, not string', () => {
		expect(node.$type).toBe(rs.kinds.FunctionItem);
		expect(typeof node.$type).toBe('number');
	});

	it('sourceOf is Factory (factory provenance)', () => {
		expect(sourceOf(node)).toBe(Source.Factory);
	});
});

describe('Factory shape — leaf node', () => {
	// A leaf node is one that holds $text, e.g. identifier
	const leaf = rs.build.identifier('x42');

	it('leaf: $text is present and equals the input', () => {
		expect(leaf.$text()).toBe('x42');
	});

	it('leaf: no _<name> keys (no fields)', () => {
		const keys = Object.keys(leaf);
		expect(keys.filter((k) => k.startsWith('_'))).toEqual([]);
	});

	it('leaf: no $fields', () => {
		expect((leaf as unknown as Record<string, unknown>)['$fields']).toBeUndefined();
	});

	it('leaf: $update writes its text, so it is not frozen, and its own keys stay the kind and the text', () => {
		const own = rs.build.identifier('x42');
		own.$update((draft) => void (draft.text = 'x43'));
		expect(own.$text()).toBe('x43');
		expect(Object.keys(own)).toEqual(['$type', '$text']);
	});
});

// ---------- $with namespace ----------

// `$with` EXISTS on factory output — the factories emitter builds it inline
// per kind (the passing plain-`it` case below pins that). Still unshipped,
// pinned by the `it.fails` cases: $with non-enumerability, the frozen-result
// contract, and Object.keys exclusion.
describe('$with namespace', () => {
	const original = rs.build.functionItem({ name: 'original', parameters: [], body: minimalBlock } as any);

	it.fails('$with is non-enumerable on the node', () => {
		expect(isNonEnumerable(original, '$with')).toBe(true);
	});

	it('$with.name produces an updated node', () => {
		const original = verifying.build.functionItem({ name: 'original', parameters: [], body: minimalBlock } as any);
		const withNs = (original as unknown as Record<string, unknown>)['$with'] as Record<string, unknown>;
		expect(withNs).toBeDefined();
		const setters = withNs as { name(v: unknown): unknown };
		expect(typeof setters.name).toBe('function');
		expect(() => setters.name('updated')).toThrow(/a strict factory takes a built node, not a string/);
		const updated = setters.name(rs.build.identifier('updated')) as unknown as { $render(): string };
		expect(updated.$render()).toContain('updated');
	});

	it.fails('$with produces a new frozen node; original is unchanged', () => {
		const withNs = (original as unknown as Record<string, unknown>)['$with'] as Record<string, unknown>;
		const nameFn = withNs['name'] as (v: unknown) => unknown;
		const updated = nameFn('changed') as unknown as Record<string, unknown>;
		// original unchanged
		expect((original as unknown as Record<string, unknown>)['_name']).toBe('original');
		// updated is frozen
		expect(Object.isFrozen(updated)).toBe(true);
	});

	it.fails('$with is not included in Object.keys()', () => {
		expect(Object.keys(original)).not.toContain('$with');
	});
});

// ---------- JSON serialization ----------

describe('JSON serialization', () => {
	it('refuses a node by name, and with one function every node shares', () => {
		const node = rs.build.functionItem({ name: 'serialize_me', parameters: [], body: minimalBlock } as any);
		const parsed = rs.parse('fn f() {}').statements()[0]!;
		expect(() => JSON.stringify(node)).toThrow('toJSON: a node has no JSON form');
		expect(() => JSON.stringify({ wrapped: [parsed] })).toThrow('toJSON: a node has no JSON form');
		expect((node as unknown as { toJSON: unknown }).toJSON).toBe((parsed as unknown as { toJSON: unknown }).toJSON);
		expect(() => JSON.parse('{}', rs.reviver)).toThrow('reviver: a node has no JSON form to revive');
	});
});

// ---------- container node shape ----------

describe('Factory shape — container node', () => {
	// declarationList() is a pure container with variadic children and no named fields.
	const container = rs.build.declarationList();

	it('container: variadic child slot uses its kind-derived storage key, even when empty', () => {
		// Kind-named slots (docs/archive/superpowers/specs/2026-05-17-kind-named-slots-design.md)
		// give every positional slot — including a container's repeated-child
		// slot — its own kind-derived `_<kind>` storage key, present as a
		// structural fact regardless of whether the array is empty. There is
		// no generic `$children` fallback key.
		const storageKeys = Object.keys(dataOf(container)).filter((k) => k.startsWith('_'));
		// Repeated/array slots carry pluralized kind-derived storage keys.
		expect(storageKeys).toEqual(['_declarations']);
	});

	// See the "CONFIRMED DEFERRED" note above the branch-node isFrozen case —
	// freeze is deliberately not yet wired.
	it.fails('container: Object.isFrozen() returns true', () => {
		expect(Object.isFrozen(container)).toBe(true);
	});

	it('container: $type is correct', () => {
		expect(container.$type).toBe(rs.kinds.DeclarationList);
	});
});

// ---------- collision safety (SC-001) ----------

describe('$fields absent from factory output', () => {
	// Test a variety of node kinds to confirm $fields is never present
	const nodes = [
		rs.build.functionItem({ name: 'f', parameters: [], body: minimalBlock } as any),
		rs.build.declarationList(),
		rs.build.identifier('x1')
	];

	it.each(nodes.map((n, i) => [`node[${i}]`, n] as const))('SC-001: %s has no $fields key', (_label, n) => {
		expect((n as unknown as Record<string, unknown>)['$fields']).toBeUndefined();
		expect(Object.keys(n)).not.toContain('$fields');
	});
});

// ---------- object storage: shared members ----------

type Members = Record<string, unknown>;
const membersOf = (node: object, member: '$with' | '$trivia'): Members => (node as unknown as Record<string, Members>)[member]!;

describe('object storage: a kind shares its member functions, and a spread copy is a node', () => {
	const statement = (name: string) => rs.build.expressionStatement(rs.build.identifier(name));
	const built = () => [rs.build.block({ statements: [] }), rs.build.block({ statements: [statement('a')] })] as const;
	const read = () => [rs.parse('fn f() {}\n'), rs.parse('fn g() { h(); }\n')] as const;

	it.each([
		['built', built],
		['read', read]
	] as const)('two %s nodes of one kind call the same $with and $trivia functions', (_label, pair) => {
		const [a, b] = pair();
		for (const member of ['$with', '$trivia'] as const) {
			const names = Object.keys(membersOf(a, member));
			expect(names.length).toBeGreaterThan(0);
			for (const name of names) expect(membersOf(a, member)[name]).toBe(membersOf(b, member)[name]);
		}
	});

	it('a spread copy of a built or read node carries its handle, renders, edits and is a child as the node is', () => {
		const block = rs.build.block({ statements: [statement('a')] });
		const file = rs.parse('fn f() { a; }\n');
		for (const node of [block, file] as const) {
			const copy = { ...node };
			expect((copy as unknown as Record<symbol, unknown>)[HANDLE]).toBe((node as unknown as Record<symbol, unknown>)[HANDLE]);
			expect(copy.$render()).toBe(node.$render());
			expect(copy.$trivia.leading()).toEqual(node.$trivia.leading());
		}
		expect({ ...block }.$with.statements(statement('b')).$render()).toBe(block.$with.statements(statement('b')).$render());
		expect({ ...file }.$with.statements(...file.statements()).$render()).toBe(file.$with.statements(...file.statements()).$render());
		const fn = (body: object) => rs.build.functionItem({ name: 'f', parameters: rs.build.parameters(), body } as never).$render();
		expect(fn({ ...block })).toBe(fn(block));
	});
});
