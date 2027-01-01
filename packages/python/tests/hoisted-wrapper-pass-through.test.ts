// The typed `$with.arguments` takes the list node only; these calls pass
// items, which the runtime setter admits, through the untyped path.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { dataOf, isCoordinate } from '@semmetree/common/utils';
import python from '../src/index.ts';

const SOURCE = 'match x:\n    case C(a, b):\n        pass\n';

function coordinatesOf(value: unknown, kind: number, seen = new Set<unknown>()): unknown[] {
	if (value === null || typeof value !== 'object' || seen.has(value)) return [];
	seen.add(value);
	if (isCoordinate(value)) return value.$type === kind ? [value] : [];
	const children = Array.isArray(value) ? value : Object.entries(value).flatMap(([key, child]) => (key.startsWith('_') ? [child] : []));
	return children.flatMap((child) => coordinatesOf(child, kind, seen));
}

function rootCause(error: unknown): string {
	let cause = error;
	while (cause instanceof Error && cause.cause !== undefined) cause = cause.cause;
	return String(cause);
}

describe.each(['arena', 'object'] as const)('a hoisted setter given an item of its wrapper`s kind, %s storage', (nodeStorage) => {
	async function patternOf() {
		const engine = await createEngine(python, { nodeStorage, verifyStructure: 'runtime' });
		const kinds = engine.kinds as unknown as Record<string, number>;
		const root: any = engine.parse(SOURCE);
		const pattern: any = [...root.$query().$descendants].find((node: any) => node?.$type === kinds.ClassPattern);
		const [first, second] = pattern.arguments();
		return { engine, kinds, root, pattern, first, second };
	}

	it('passes a built node of that kind through', async () => {
		const { engine, pattern, first, second } = await patternOf();
		using _ = engine;
		expect(String(pattern.$with.arguments((engine.build as any).casePattern(first), second).$render())).toBe('C(a, b)');
	});

	it('passes a parsed node of that kind through', async () => {
		const { engine, kinds, root, pattern, second } = await patternOf();
		using _ = engine;
		const parsed = [...root.$query().$descendants].filter((node: any) => node?.$type === kinds.CasePattern)[1];
		expect(String(pattern.$with.arguments(parsed, second).$render())).toBe('C(a, b)');
	});

	it('builds a config carrying that kind`s $type instead of passing it through as a node', async () => {
		const { engine, kinds, pattern, first, second } = await patternOf();
		using _ = engine;
		let refusal: unknown;
		try {
			pattern.$with.arguments({ $type: kinds.CasePattern, _content: first }, second);
		} catch (error) {
			refusal = error;
		}
		expect(rootCause(refusal)).toMatch(/CasePattern\.content: a strict factory takes a built .*, not a node of kind/);
	});
});

describe('a hoisted setter given a coordinate of its wrapper`s kind, object storage', () => {
	it('passes it through', async () => {
		using engine = await createEngine(python, { nodeStorage: 'object', verifyStructure: 'runtime' });
		const kinds = engine.kinds as unknown as Record<string, number>;
		const root: any = engine.parse(SOURCE, { depth: 4 });
		const [coordinate] = coordinatesOf(dataOf(root), kinds.CasePattern!);
		expect(isCoordinate(coordinate)).toBe(true);
		const pattern: any = [...root.$query().$descendants].find((node: any) => node?.$type === kinds.ClassPattern);
		const [, second] = pattern.arguments();
		expect(String(pattern.$with.arguments(coordinate, second).$render())).toBe('C(C(a, b), b)');
	});
});
