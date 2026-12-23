import { resolve as resolvePath } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { buildNodeMap, load, storageNodeOf } from '../src/codegen-surface.ts';

interface Agreement {
	readonly agreed: ReadonlySet<string>;
	readonly mismatches: readonly string[];
	readonly refused: readonly string[];
	readonly uncovered: readonly string[];
}

const EXPECTED_REFUSAL = /reserved word|picks no arm|matches none|is an enum member, given by its kind id/;

async function agreementOf(grammar: string): Promise<Agreement> {
	const nodeMap = await buildNodeMap(grammar);
	const { slotResolverKinds } = await load('modelFrom');
	const loadGrammar = (file: string): Promise<any> => import(/* @vite-ignore */ pathToFileURL(resolvePath(import.meta.dirname, '..', '..', grammar, 'src', file)).href);
	const definition = (await loadGrammar('index.ts')).default;
	const { KIND_NAMES } = await loadGrammar('types.ts');
	const coerce = await loadGrammar('factories/coerce.ts');
	using created = await createEngine(definition);
	const engine = created as unknown as { build: Record<string, (text: string) => Record<string, () => unknown>> };
	const nameOf = (value: unknown): string | undefined => {
		const first = Array.isArray(value) ? value[0] : value;
		return typeof first === 'number' ? `id:${first}` : first === undefined || first === null ? undefined : KIND_NAMES.get((first as { $type: number }).$type);
	};
	const agreed = new Set<string>();
	const mismatches: string[] = [];
	const refused: string[] = [];
	const uncovered: string[] = [];
	const itemKinds = (via: string): ReadonlySet<string> => {
		const node = nodeMap.nodes.get(via);
		const storage = node === undefined ? undefined : storageNodeOf(node);
		if (storage === undefined || storage.constructor.name !== 'AssembledList' || storage.slots.length !== 1) return new Set();
		const { leafKinds, branchKinds } = slotResolverKinds(storage.slots[0]!, nodeMap);
		return new Set([...leafKinds, ...branchKinds]);
	};
	const settle = (where: string, text: string, via: string, build: () => unknown): void => {
		const label = `${where} ${JSON.stringify(text)}`;
		try {
			const got = nameOf(build());
			if (got === via || (got !== undefined && itemKinds(via).has(got))) agreed.add(label);
			else mismatches.push(`${label}: stamped ${via}, built ${got}`);
		} catch (error) {
			const message = (error as Error).message;
			(EXPECTED_REFUSAL.test(message) ? refused : mismatches).push(`${label}: ${message}`);
		}
	};
	for (const [kind, node] of nodeMap.nodes) {
		const storage = storageNodeOf(node);
		for (const slot of storage.slots) {
			const where = `${kind}.${slot.propertyName}`;
			for (const [text, via] of slot.bareRoutes) {
				const build = node.irKey === undefined ? undefined : engine.build[node.irKey];
				const resolve = (coerce as Record<string, unknown>)[`resolve${node.typeName}_${slot.propertyName}`];
				if (storage.slots.length === 1 && build !== undefined) {
					settle(where, text, via, () => {
						const built = build(text);
						return built[slot.propertyName]!.call(built);
					});
				} else if (typeof resolve === 'function') settle(where, text, via, () => resolve(text));
				else uncovered.push(`${where} ${JSON.stringify(text)}`);
			}
		}
	}
	return { agreed, mismatches, refused, uncovered };
}

const WITNESSES: Readonly<Record<string, readonly string[]>> = {
	rust: ['closure_parameters.parameters "true"', 'closure_parameters.parameters "false"'],
	csharp: [],
	typescript: [],
	java: []
};

describe('a slot\'s stamped bare routes agree with the resolver the generated coercer runs', () => {
	for (const grammar of Object.keys(WITNESSES)) {
		it(grammar, async () => {
			const { agreed, mismatches, uncovered } = await agreementOf(grammar);
			expect(mismatches).toEqual([]);
			expect(agreed.size).toBeGreaterThan(0);
			for (const witness of WITNESSES[grammar]!) expect(agreed.has(witness), witness).toBe(true);
			expect(uncovered.filter((entry) => WITNESSES[grammar]!.includes(entry))).toEqual([]);
		}, 300_000);
	}
});
