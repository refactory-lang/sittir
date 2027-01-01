import { resolve as resolvePath } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { buildNodeMap, load, storageNodeOf } from '../src/codegen-surface.ts';

interface Agreement {
	readonly agreed: ReadonlySet<string>;
	readonly mismatches: readonly string[];
	readonly refused: readonly string[];
}

const EXPECTED_REFUSAL = /reserved word|: takes .*, not "|is an enum member, given by its kind id/;

const loadGrammar = (grammar: string, file: string): Promise<any> => import(/* @vite-ignore */ pathToFileURL(resolvePath(import.meta.dirname, '..', '..', grammar, 'src', file)).href);

const nodeMaps = new Map<string, ReturnType<typeof buildNodeMap>>();
const nodeMapOf = (grammar: string): ReturnType<typeof buildNodeMap> => {
	const known = nodeMaps.get(grammar);
	if (known !== undefined) return known;
	const made = buildNodeMap(grammar);
	nodeMaps.set(grammar, made);
	return made;
};

async function agreementOf(grammar: string): Promise<Agreement> {
	const nodeMap = await nodeMapOf(grammar);
	const { slotResolverKinds } = await load('modelFrom');
	const definition = (await loadGrammar(grammar, 'index.ts')).default;
	const { KIND_NAMES } = await loadGrammar(grammar, 'types.ts');
	const coerce = await loadGrammar(grammar, 'factories/coerce.ts');
	using created = await createEngine(definition);
	const engine = created as unknown as { build: Record<string, (text: string) => Record<string, () => unknown>> };
	const nameOf = (value: unknown): string | undefined => {
		const first = Array.isArray(value) ? value[0] : value;
		return typeof first === 'number' ? `id:${first}` : first === undefined || first === null ? undefined : KIND_NAMES.get((first as { $type: number }).$type);
	};
	const agreed = new Set<string>();
	const mismatches: string[] = [];
	const refused: string[] = [];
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
			}
		}
	}
	return { agreed, mismatches, refused };
}

const REFUSED: Readonly<Record<string, readonly string[]>> = {
	rust: [
		'closure_parameters.parameters "true": ClosureParameter.content: \'true\' is an enum member, given by its kind id: kinds.TrueKeyword',
		'closure_parameters.parameters "false": ClosureParameter.content: \'false\' is an enum member, given by its kind id: kinds.FalseKeyword'
	],
	csharp: [],
	typescript: [],
	java: []
};

/** Grammars whose only texts to ask about are reserved words, which every builder refuses: in java they name primitive types, and the slots hold expressions. */
const ALL_REFUSED: ReadonlySet<string> = new Set(['java']);

interface ClosureParameter {
	readonly $type: number;
	content(): number;
}

describe('a slot\'s stamped bare routes agree with the resolver the generated coercer runs', () => {
	for (const grammar of Object.keys(REFUSED)) {
		it(grammar, async () => {
			const { agreed, mismatches, refused } = await agreementOf(grammar);
			expect(mismatches).toEqual([]);
			expect(agreed.size > 0).toBe(!ALL_REFUSED.has(grammar));
			expect(agreed.size + refused.length).toBeGreaterThan(0);
			expect(refused).toEqual(expect.arrayContaining([...REFUSED[grammar]!]));
		}, 300_000);
	}

	it('rust: a boolean member\'s kind id at a closure parameter builds that member of the boolean literal', async () => {
		const members = ((await nodeMapOf('rust')).nodes.get('boolean_literal') as unknown as { resolvedByText: ReadonlyMap<string, { kind: string; id: number }> }).resolvedByText;
		const { KIND_NAMES } = await loadGrammar('rust', 'types.ts');
		using engine = await createEngine((await loadGrammar('rust', 'index.ts')).default);
		const { closureParameters } = (engine as unknown as { build: { closureParameters: (id: number) => { parameters(): readonly ClosureParameter[] } } }).build;
		expect(members.size).toBe(2);
		for (const [text, member] of members) {
			const built = closureParameters(member.id);
			const [parameter] = built.parameters();
			expect(KIND_NAMES.get(parameter!.$type)).toBe('closure_parameter');
			expect(KIND_NAMES.get(parameter!.content())).toBe(member.kind);
			expect(String(engine.render(built as never))).toBe(`|${text}|`);
		}
	}, 300_000);
});
