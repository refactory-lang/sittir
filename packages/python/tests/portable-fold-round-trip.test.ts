import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';

type Held = { readonly $type: number; readonly [accessor: string]: unknown };

const call = (node: Held, accessor: string): Held => (node[accessor] as () => Held)();
const listed = (node: Held, accessor: string): readonly Held[] => (node[accessor] as () => readonly Held[])();

const ROWS: readonly (readonly [source: string, held: (root: Held) => Held, kind: number])[] = [
	['match x:\n    case [a], b:\n        pass\n', (root) => listed(call(listed(listed(root, 'statements')[0]!, 'body')[0]!, 'pattern'), 'elements')[0]!, python.kinds.CaseListPattern],
	['[a], b = c\n', (root) => listed(call(call(listed(call(listed(root, 'statements')[0]!, 'statements'), 'items')[0]!, 'content'), 'name'), 'elements')[0]!, python.kinds.ListPattern]
];

describe.each(['object', 'arena'] as const)('a bare tuple read through the fold, in %s storage', async (nodeStorage) => {
	const runtime = await portableRuntime(await sharedEngine(() => createEngine(python, { api: 'strict', nodeStorage })));

	it.each(ROWS)('%j builds back through its holder, holding the kind its parse holds', (source, held, kind) => {
		const parsed = runtime.engine.parse(source) as unknown as Held;
		const built = runtime.build(runtime.read(parsed as never) as never) as unknown as Held;
		expect(String(runtime.engine.render(built as never))).toBe(source);
		const kindOf = (node: Held): number => (node.$type === python.kinds.CasePattern || node.$type === python.kinds.SimplePattern ? kindOf(call(node, 'content')) : node.$type);
		expect([kindOf(held(built)), kindOf(held(parsed))]).toEqual([kind, kind]);
	});
});
