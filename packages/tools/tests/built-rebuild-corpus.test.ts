// Every corpus case the factory validator builds as records, on every grammar:
// each built node, handed to its own builder as reference data (nodeToConfig
// reading a built node's slots), rebuilds to the same structure. The validator
// hands built children to their parents' builders as they are, so this is the
// one place a built node is rebuilt from its slots. A leaf rebuilds to its kind
// and text: a leaf builder's result holds no trivia until it is placed, so a
// leaf's comments reach a copy only through its holder. Once the validator has
// released its roots, the built arena holds no record, on the raw surface and
// on the ir surface, where a seated group is read apart into its parent's call
// and so is never built on its own. A case whose build refuses releases the
// children it built for it too, so a corpus with refused cases holds no record
// either; the refusal is made here, by one kind's factory throwing.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { isLeafLiteral, isNode, snapshotOf, storedSlotValues } from '@sittir/common/utils';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import {
	buildFactoryNodeFromReference,
	loadNativeEngine,
	loadNodeModel,
	loadScopedFactoryMap,
	loadSlotAccessorOf,
	loadStorageKindNameFromId,
	useValidationNodeStorage,
	type FactoryDispatchArtifacts,
	type ReadNodeLike,
	disposeNativeEngines
} from '../src/validate/common.ts';
import { validateFactoryStorage } from '../src/validate/factory-storage.ts';
import { requireGrammarModule } from '../src/grammar-internals.ts';
import { structureOf } from '../../../examples/helpers.ts';

const refusing = vi.hoisted(() => ({ kind: undefined as string | undefined }));

vi.mock('../src/grammar-internals.ts', async (original) => {
	const real = await original<typeof import('../src/grammar-internals.ts')>();
	const refuse = (): never => {
		throw new Error('refused by the test');
	};
	return {
		...real,
		requireGrammarModule: async (grammar: string, module: string) => {
			const loaded = await real.requireGrammarModule(grammar, module as 'factories/raw.ts');
			const kind = refusing.kind;
			return module !== 'factories/raw.ts' || kind === undefined ? loaded : { ...loaded, _factoryMap: { ...loaded._factoryMap, [kind]: refuse } };
		}
	};
});

afterAll(disposeNativeEngines);

useValidationNodeStorage('arena');

async function artifactsOf(grammar: string): Promise<FactoryDispatchArtifacts> {
	const model = await loadNodeModel(grammar);
	return {
		factoryMap: await loadScopedFactoryMap(grammar, (await requireGrammarModule(grammar, 'factories/raw.ts'))._factoryMap),
		factoryShapes: model.factoryShapes,
		fieldAliasMap: model.fieldAliasMap,
		factoryFields: model.factoryFields,
		factorySlots: model.factorySlots
	};
}

function items(value: unknown): readonly unknown[] | undefined {
	if (value === null || typeof value !== 'object' || isNode(value) || !(Symbol.iterator in value)) return undefined;
	return [...(value as Iterable<unknown>)];
}

function builtViews(node: object, out: Set<object>): Set<object> {
	if (arenaRefOf(node) === undefined || out.has(node)) return out;
	out.add(node);
	for (const [, value] of storedSlotValues(node)) {
		for (const child of items(value) ?? [value]) if (isNode(child)) builtViews(child, out);
	}
	return out;
}

const structure = (node: unknown): string => JSON.stringify(structureOf(snapshotOf(node as object)));
const leafOf = (node: unknown): string => {
	const leaf = node as { readonly $type: number; $text(): string };
	return JSON.stringify({ $type: leaf.$type, $text: leaf.$text() });
};

describe.each(['rust', 'typescript', 'python', 'regex', 'scm'])('the %s corpus, built as records', (grammar) => {
	it(
		'rebuilds each built node from its own slots, and holds no record once its roots are released',
		async () => {
			const engine = await loadNativeEngine(grammar);
			const artifacts = await artifactsOf(grammar);
			const kindNameFromId = await loadStorageKindNameFromId(grammar);
			const accessorOf = await loadSlotAccessorOf(grammar);
			const failed = new Map<string, string>();
			let rebuilt = 0;
			await validateFactoryStorage(grammar, 'native', {
				onBuilt: (built, at) => {
					for (const view of builtViews(built, new Set())) {
						const kind = kindNameFromId((view as { readonly $type: number }).$type);
						if (kind === undefined || artifacts.factoryMap[kind] === undefined || artifacts.factoryShapes[kind] === 'constant') continue;
						try {
							const copy = buildFactoryNodeFromReference(view as ReadNodeLike, kind, artifacts, { kindNameFromId, accessorOf });
							rebuilt++;
							const [want, got] = isLeafLiteral(copy) ? [leafOf(view), leafOf(copy)] : [structure(view), structure(copy)];
							if (got !== want) failed.set(kind, `${at.entry}: ${got.slice(0, 160)}`);
							if (copy !== view) (copy as Partial<Disposable> | null)?.[Symbol.dispose]?.();
						} catch (error) {
							failed.set(kind, `${at.entry}: throws ${(error as Error).message.slice(0, 160)}`);
						}
					}
				}
			});
			expect(rebuilt).toBeGreaterThan(0);
			expect(Object.fromEntries(failed)).toEqual({});
			expect(engine.diagnostics.arenaMemory?.()?.live).toBe(0);
		},
		FULL_PIPELINE_TIMEOUT
	);

	it(
		'holds no record once the ir lane releases its roots: a group its seat reads apart is never built',
		async () => {
			const engine = await loadNativeEngine(grammar);
			const live = (): number | undefined => engine.diagnostics.arenaMemory?.()?.live;
			const before = live();
			await validateFactoryStorage(grammar, 'native', { surface: 'ir' });
			expect(live()).toBe(before);
		},
		FULL_PIPELINE_TIMEOUT
	);
});

describe.each(['csharp', 'java'])('the %s corpus, built as records, with cases whose build refuses', (grammar) => {
	it(
		'holds no record once the validator has released its roots, a refused case included',
		async () => {
			const engine = await loadNativeEngine(grammar);
			const live = (): number | undefined => engine.diagnostics.arenaMemory?.()?.live;
			const before = live();
			refusing.kind = 'class_declaration';
			try {
				const result = await validateFactoryStorage(grammar, 'native');
				expect(result.errors.some((error) => error.message === 'factory threw: refused by the test')).toBe(true);
			} finally {
				refusing.kind = undefined;
			}
			expect(live()).toBe(before);
		},
		FULL_PIPELINE_TIMEOUT
	);
});
