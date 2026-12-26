import { afterAll, describe, expect, it } from 'vitest';
import { verifyManifestForGrammar } from '../../../codegen/src/scripts/generated-manifest.ts';
import { isNode, TREE, treeTokenOf } from '@sittir/common/utils';
import {
	buildReadHandle,
	loadSlotAccessorOf,
	materialize,
	materializeHoldingTree,
	readNodeOf,
	slotAccessorOf,
	walkWrappedTree,
	type AccessorThrowRecord,
	type TypedNode,
	disposeNativeEngines
} from '../validate/common.ts';

afterAll(disposeNativeEngines);

const accessorOf = slotAccessorOf({ 1: [['value', 0, undefined, '_value'], ['items', 1, undefined, '_items'], ['statements', 2, undefined, '_statements']] }, { listSeparators: {} }, (id) => (id === 1 ? 'node' : 'leaf'));

function leaf(type: number, text: string): TypedNode {
	return { $type: type, $text: text };
}

const typescriptGeneratedClean = verifyManifestForGrammar('typescript').ok;

function asRecord(value: unknown): Record<string, unknown> {
	if (typeof value !== 'object' || value === null) {
		throw new TypeError('expected object');
	}
	return value as Record<string, unknown>;
}

describe('wrapped tree materialization', () => {
	it('keeps each node it copies a node of its tree where the copy is to hold it, and makes plain data otherwise', () => {
		const token = { treeId: 1 };
		const child = { ...leaf(21, 'child'), [TREE]: token };
		const root = {
			$type: 1,
			_items: child,
			items() {
				return child;
			},
			[TREE]: token
		} satisfies TypedNode;
		const materialized = materializeHoldingTree(root, accessorOf);
		expect(isNode(materialized)).toBe(true);
		expect(isNode(materialize(root, accessorOf))).toBe(false);
		expect(treeTokenOf(materialized)).toBe(token);
		expect(treeTokenOf(asRecord(materialized)._items as object)).toBe(token);
	});

	it('walks method-based wrap storage through semantic accessors', () => {
		const wrappedFieldChild = leaf(11, 'field');
		const wrappedChildrenChild = leaf(21, 'child');
		const root = {
			$type: 1,
			
			_value: leaf(10, 'raw-field'),
			_items: leaf(20, 'raw-child'),
			value() {
				return wrappedFieldChild;
			},
			items() {
				return wrappedChildrenChild;
			},
			$with: {
				value() {
					return undefined;
				}
			}
		} satisfies TypedNode;

		const visited: number[] = [];
		walkWrappedTree(root, accessorOf, (node) => {
			visited.push(node.$type);
		});

		expect(visited).toEqual([1, 11, 21]);
	});

	it('reports a throwing accessor and never falls back to raw storage', () => {
		const rawFieldChild = leaf(10, 'raw-field');
		const rawChildrenChild = leaf(20, 'raw-child');
		const root = {
			$type: 1,
			
			_value: rawFieldChild,
			_items: [rawChildrenChild],
			value() {
				throw new Error('boom');
			},
			items() {
				throw new Error('boom');
			}
		} satisfies TypedNode;

		const visited: number[] = [];
		const thrown: AccessorThrowRecord[] = [];
		walkWrappedTree(
			root,
			accessorOf,
			(node) => {
				visited.push(node.$type);
			},
			(rec) => thrown.push(rec)
		);

		expect(visited).toEqual([1]);
		expect(thrown.map(({ key, accessor }) => [key, accessor])).toEqual([
			['_value', 'value'],
			['_items', 'items']
		]);
	});

	it('projects wrapped nodes into plain native-render data', () => {
		const wrappedFieldChild = {
			...leaf(11, 'field'),
			$render() {
				return 'field';
			}
		};
		const wrappedChildrenChild = {
			...leaf(21, 'child'),
			$render() {
				return 'child';
			}
		};
		const root = {
			$type: 1,
			
			_value: leaf(10, 'raw-field'),
			_items: leaf(20, 'raw-child'),
			value() {
				return wrappedFieldChild;
			},
			items() {
				return wrappedChildrenChild;
			},
			$render() {
				return 'root';
			},
			$with: {
				value() {
					return undefined;
				}
			}
		} satisfies TypedNode;

		const materialized = asRecord(materialize(root, accessorOf));

		expect(materialized.$type).toBe(1);
		expect(materialized._value).toMatchObject({ $type: 11, $text: 'field' });
		expect(materialized._items).toEqual({ $type: 21, $text: 'child' });
		expect(materialized).not.toHaveProperty('value');
		expect(materialized).not.toHaveProperty('items');
		expect(materialized).not.toHaveProperty('$render');
		expect(materialized).not.toHaveProperty('$with');
	});

	it.skipIf(!typescriptGeneratedClean)(
		'materializes typescript function signatures without requiring a surfaced semicolon',
		async () => {
			const source = 'export async function readFile(filename: string): Promise<Buffer>';
			const handle = await buildReadHandle('typescript', source);
			const readNode = await readNodeOf('typescript');
			const root = readNode(handle) as {
				statements: () => Array<{ content: () => unknown }>;
			};
			// export_statement and export_statement_default are flattened into
			// their variants, so the statement read is the
			// export_statement_default_declaration node, whose `content` slot
			// holds the declaration.
			const declarationArm = root.statements()[0]!;

			// The core claim: reading a function signature whose trailing
			// semicolon is ASI-derived (no real `;` byte in the source) must
			// not throw. The ASI-derived automatic_semicolon legitimately
			// remains present in the materialized (wrap-layer) data — it's
			// needed for round-trip fidelity — so its absence there isn't
			// something to assert; `renderAs` (grammar.sittir.ts) only
			// affects RENDER output, not this structural layer.
			expect(() => declarationArm.content()).not.toThrow();

			// A read leaf materializes as itself — its text and the coordinate
			// it was read at — not as bare text.
			const declaration = asRecord(materialize(declarationArm.content(), await loadSlotAccessorOf('typescript')));
			expect(asRecord(declaration._name).$text).toBe('readFile');
		}
	);
});
