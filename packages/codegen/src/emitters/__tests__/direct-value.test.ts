import { describe, expect, it } from 'vitest';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { looseModule, type LooseModule } from '../../__tests__/helpers/loose-module.ts';
import { directSlotOf } from '../../compiler/model/from.ts';
import { classifyFromEmission } from '../../compiler/model/shared.ts';
import type { NodeMap } from '../../compiler/types.ts';

const GRAMMARS = ['go', 'java', 'python', 'rust', 'typescript', 'csharp', 'regex', 'scm'] as const;

interface DirectBuilder {
	readonly kind: string;
	readonly coercer: string;
	readonly member: string;
	readonly key: string;
}

type Model = Awaited<ReturnType<typeof emitReadyModel>>;

function directBuildersOf({ nodeMap, kindEntries }: Model): readonly DirectBuilder[] {
	return [...nodeMap.nodes].flatMap(([kind, node]) => {
		const slot = classifyFromEmission(kind, node, { nodeMap, kindEntries }) === 'emit' ? directSlotOf(node, nodeMap) : undefined;
		const entry = kindEntries.find((candidate) => candidate.kind === kind);
		return slot === undefined || entry === undefined ? [] : [{ kind, coercer: node.fromFunctionName!, member: entry.member, key: slot.propertyName }];
	});
}

const slotNameOf = (nodeMap: NodeMap, kind: string): string | undefined => directSlotOf(nodeMap.nodes.get(kind)!, nodeMap)?.propertyName;

function outcomeOf(build: () => unknown): unknown {
	try {
		return { built: build() };
	} catch (error) {
		return { refused: String(error) };
	}
}

const loadedModel = new Map<string, Promise<{ readonly model: Model; readonly module: LooseModule }>>();

function loaded(grammar: string): Promise<{ readonly model: Model; readonly module: LooseModule }> {
	const known = loadedModel.get(grammar) ?? emitReadyModel(grammar).then((model) => ({ model, module: looseModule({ grammar, nodeMap: model.nodeMap, generatedIdTables: model.generatedIdTables }) }));
	loadedModel.set(grammar, known);
	return known;
}

describe.each(GRAMMARS)('%s: a builder given one slot\'s value', (grammar) => {
	it('has builders that take one', async () => {
		expect(directBuildersOf((await loaded(grammar)).model).length).toBeGreaterThan(0);
	}, 120_000);

	it('does what its config with that slot does, refusals included', async () => {
		const { model, module } = await loaded(grammar);
		const [some, other] = Object.keys(module.kinds);
		for (const { coercer, member, key } of directBuildersOf(model)) {
			const foreign = module.node(member === some ? other! : some!);
			for (const value of ['x', '1', '', 1, 2n, true, module.kinds[some!], [], ['x'], [foreign], foreign]) {
				const direct = outcomeOf(() => module.loose[coercer]!(value));
				expect(direct, `${coercer}(${String(value)})`).toEqual(outcomeOf(() => module.loose[coercer]!({ [key]: value })));
			}
		}
	}, 120_000);

	it('gives back a node of its own kind', async () => {
		const { model, module } = await loaded(grammar);
		for (const { coercer, member } of directBuildersOf(model)) {
			const own = module.node(member);
			expect(module.loose[coercer]!(own), coercer).toBe(own);
		}
	}, 120_000);
});

describe('the slot a builder takes directly', () => {
	it('is the one slot the grammar requires, also where a default fills it', async () => {
		const { nodeMap } = (await loaded('rust')).model;
		expect(slotNameOf(nodeMap, 'use_declaration')).toBe('argument');
		expect(slotNameOf(nodeMap, 'loop_expression')).toBe('body');
		expect(slotNameOf(nodeMap, 'async_block')).toBe('body');
		expect(slotNameOf(nodeMap, 'function_type_pointer')).toBe('parameters');
	}, 120_000);

	it('is none where the grammar requires more, also where defaults fill the others', async () => {
		const { nodeMap } = (await loaded('rust')).model;
		expect(slotNameOf(nodeMap, 'function_item')).toBeUndefined();
		expect(slotNameOf(nodeMap, 'binary_expression')).toBeUndefined();
	}, 120_000);

	it('leaves out a slot that the default form fixes', async () => {
		expect(slotNameOf((await loaded('rust')).model.nodeMap, 'range_pattern_upper_bounded')).toBe('end');
	}, 120_000);

	it('is never a slot of fixed text, nor one that only opens or closes', async () => {
		expect(slotNameOf((await loaded('typescript')).model.nodeMap, 'break_statement')).toBeUndefined();
		expect(slotNameOf((await loaded('rust')).model.nodeMap, 'string_literal')).toBeUndefined();
		expect(slotNameOf((await loaded('rust')).model.nodeMap, 'raw_string_literal')).toBeUndefined();
		expect(slotNameOf((await loaded('csharp')).model.nodeMap, 'preproc_region')).toBeUndefined();
	}, 120_000);

	it('is none where the builder reads its own text', async () => {
		const { nodeMap } = (await loaded('rust')).model;
		expect(slotNameOf(nodeMap, 'float_literal')).toBeUndefined();
		expect(slotNameOf(nodeMap, 'integer_literal_decimal')).toBeUndefined();
	}, 120_000);
});
