import { beforeAll, describe, expect, it } from 'vitest';
import type { QueryModifiers, QueryPaths, QuerySlotModifiers } from '@semmetree/types';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import type { PortableQueryEmitInput } from '../../inputs/portable-query.ts';
import { emitThroughPin, loadEmitted } from './support.ts';

const CALL = 1;
const METHOD = 2;
const FUNCTION = 3;
const ASYNC = { op: 'present', slots: { [FUNCTION]: 1 } } as const;
const HELD = { types: [], kinds: [FUNCTION] } as const;

const input: PortableQueryEmitInput = {
	imports: { is: './is.js', types: '@semmetree/types' },
	paths: [
		{ path: 'declaration', namespace: true, kinds: [FUNCTION, METHOD], tested: [] },
		{ path: 'expression.call', namespace: false, kinds: [CALL], tested: [] }
	],
	modifiers: { [FUNCTION]: { async: ASYNC, static: null }, [METHOD]: { async: ASYNC } },
	slotModifiers: { [CALL]: { callee: { async: HELD, static: { kind: FUNCTION } }, items: { async: HELD } } }
};

describe.skipIf(!isBootstrapped(bootstrapDir()))('the query module', () => {
	let queryPaths: QueryPaths;
	let queryModifiers: QueryModifiers;
	let querySlotModifiers: QuerySlotModifiers;
	beforeAll(async () => {
		({ queryPaths, queryModifiers, querySlotModifiers } = (await loadEmitted('src/portable/query.ts', input)) as unknown as {
			queryPaths: QueryPaths;
			queryModifiers: QueryModifiers;
			querySlotModifiers: QuerySlotModifiers;
		});
	});

	it('gives the kinds read at a path or namespace, in order, and nothing for a path the language does not read', () => {
		expect(queryPaths('declaration')).toEqual({ kinds: [METHOD, FUNCTION] });
		expect(queryPaths('expression.call')).toEqual({ kinds: [CALL] });
		expect([queryPaths('expression'), queryPaths('toString')]).toEqual([undefined, undefined]);
	});

	it("tells a modifier's plan from one that depends on the node's context and from one the kind does not declare", () => {
		expect(queryModifiers.planOf(FUNCTION, 'async')).toEqual(ASYNC);
		expect(queryModifiers.planOf(METHOD, 'async')).toBe(queryModifiers.planOf(FUNCTION, 'async'));
		expect([queryModifiers.planOf(FUNCTION, 'static'), queryModifiers.planOf(METHOD, 'static'), queryModifiers.planOf(CALL, 'async')]).toEqual([null, undefined, undefined]);
		expect(['async', 'static', 'const'].map(queryModifiers.isDeclared)).toEqual([true, true, false]);
	});

	it("gives a slot's test of a modifier, or the kind whose modifier depends on its context", () => {
		expect(querySlotModifiers.testOf(CALL, 'callee', 'async')).toEqual(HELD);
		expect(querySlotModifiers.testOf(CALL, 'callee', 'static')).toEqual({ kind: FUNCTION });
		expect([querySlotModifiers.testOf(CALL, 'items', 'static'), querySlotModifiers.testOf(FUNCTION, 'callee', 'async')]).toEqual([undefined, undefined]);
		expect([querySlotModifiers.isDeclared('callee', 'static'), querySlotModifiers.isDeclared('items', 'static'), querySlotModifiers.isDeclared('nope', 'async')]).toEqual([true, false, false]);
	});

	it('hands a path that needs the node its guard, and answers false for any modifier of a language that has none', () => {
		const { text } = emitThroughPin('src/portable/query.ts', {
			...input,
			paths: [{ path: 'declaration.function', namespace: false, kinds: [], tested: [{ kind: FUNCTION, byId: false, holds: ['declaration.function'], fails: [null] }], test: 'reads0' }],
			modifiers: {},
			slotModifiers: {}
		});
		expect(text).toContain("import { reads0 } from './is.js';");
		expect(text).toContain('return { kinds: [3], reads: reads0 };');
		expect(text!.match(/: \(\) => undefined/g)).toHaveLength(2);
		expect(text!.match(/: \(\) => false/g)).toHaveLength(2);
	});
});
