import { beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { nodeAddressOf, treeOf } from '@semmetree/common/utils';
import { routeReadOf } from '../../../common/src/record-view.ts';
import type { QueryPlan, StepAnchor } from '@semmetree/types';
import { bootstrapDir, isBootstrapped } from '../../../codegen/src/bootstrap/bootstrap.ts';
import { pathReader, type PathReader } from '../../../codegen/src/emitters/pinned/__tests__/support.ts';
import { slotSubjects } from '../../../common/tests/support/slot-subjects.ts';
import typescript from '../../../typescript/src/index.ts';
import { TSKindId } from '../../../typescript/src/types.ts';
import * as slots from '../../../typescript/src/slots.ts';
import { slotTableOf } from '@semmetree/model/slot-rows';

const ts = await sharedEngine(() => createEngine(typescript));

const slotOf = slotSubjects(slots);
const elements = slotOf(TSKindId.Array, 'elements');
const PROPERTIES: QueryPlan = { op: 'present', ...slotOf(TSKindId.Object, 'properties') };

const arrayIn = (source: string) => [...ts.parse(source).$query().$descendants.ofType(ts.kinds.Array)][0]!;

const readThrough = (anchor: StepAnchor): Promise<PathReader> =>
	pathReader({ fixedText: {}, entries: { [TSKindId.Array]: [{ path: 'probe', within: [], test: [{ up: 0, via: [{ ...elements, anchor }], plan: PROPERTIES }] }] } }, slotTableOf(slots));

const holdsNatively = (anchor: StepAnchor, node: ReturnType<typeof arrayIn>): boolean | undefined =>
	treeOf(node)!.query!.planHolds([nodeAddressOf(node)!], { op: 'child', ...elements, anchor, of: PROPERTIES }, routeReadOf(node))[0];

describe.skipIf(!isBootstrapped(bootstrapDir()))('an anchored step over a list with holes', () => {
	const readers = new Map<StepAnchor, PathReader>();
	beforeAll(async () => {
		for (const anchor of ['first', 'last', 'only', 'rest'] as const) readers.set(anchor, await readThrough(anchor));
	});

	it.each([
		['last', 'x = [{}, {a: 1}, ,];', true],
		['first', 'x = [, {a: 1}];', true],
		['only', 'x = [{a: 1}, ,];', true],
		['last', 'x = [{a: 1}, {}, ,];', false],
		['first', 'x = [, {}, {a: 1}];', false],
		['rest', 'x = [, {}, {a: 1}];', true],
		['rest', 'x = [, {a: 1}, {}];', false]
	] as const)('anchors on the %s value, skipping holes, in the read and natively: %s', (anchor, source, expected) => {
		const node = arrayIn(source);
		expect(node.elements()).toContain(null);
		expect(holdsNatively(anchor, node)).toBe(expected);
		expect(readers.get(anchor)!(node) === 'probe').toBe(expected);
	});
});
