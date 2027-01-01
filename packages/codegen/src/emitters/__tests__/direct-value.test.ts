import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { findOwnKindEntry } from '@semmetree/model/symbol-table';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { looseModule, type LooseModule } from '../../__tests__/helpers/loose-module.ts';
import { directSlotOf } from '../../compiler/model/from.ts';
import { classifyFromEmission } from '../../compiler/model/shared.ts';
import type { NodeMap } from '../../compiler/types.ts';

const GRAMMARS = ['go', 'java', 'python', 'rust', 'typescript', 'csharp', 'regex', 'scm'] as const;

interface DirectBuilder {
	readonly coercer: string;
	readonly member: string;
	readonly key: string;
}

type Model = Awaited<ReturnType<typeof emitReadyModel>>;

function directBuildersOf({ nodeMap, kindEntries }: Model): readonly DirectBuilder[] {
	return [...nodeMap.nodes].flatMap(([kind, node]) => {
		const slot = classifyFromEmission(kind, node, { nodeMap, kindEntries }) === 'emit' ? directSlotOf(node, nodeMap) : undefined;
		return slot === undefined ? [] : [{ coercer: node.fromFunctionName!, member: findOwnKindEntry(kindEntries, kind)!.member, key: slot.propertyName }];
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

/** Builders whose bare text is a whole name with a mark in it, never the text of the one slot they need. */
const TAKES_WHOLE_NAME: ReadonlySet<string> = new Set(['rust qualifiedIdentifier']);

const shown = (value: unknown): string => (Array.isArray(value) ? `[${value.map(shown).join(', ')}]` : typeof value === 'object' ? 'a node of another kind' : String(value));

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
				expect(direct, `${coercer}(${shown(value)})`).toEqual(outcomeOf(() => module.loose[coercer]!({ [key]: value })));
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

describe.each(GRAMMARS)("%s: a builder of the engine given one slot's value", (grammar) => {
	it.each(['object', 'arena'] as const)('builds what its config with that slot builds, and gives back a node of its own kind (%s storage)', async (nodeStorage) => {
		const { model } = await loaded(grammar);
		const language = ((await import(`../../../../${grammar}/src/index.ts`)) as { default: Parameters<typeof createEngine>[0] }).default;
		using engine = await createEngine(language, { nodeStorage });
		const build = engine.build as unknown as Readonly<Record<string, ((input: unknown) => Readonly<Record<string, () => unknown>>) | undefined>>;
		const rendered = (call: () => unknown): unknown => outcomeOf(() => String(engine.render(call() as never)));
		for (const { member, key } of directBuildersOf(model)) {
			const name = member[0]!.toLowerCase() + member.slice(1);
			const builder = build[name];
			if (typeof builder !== 'function') continue;
			for (const value of ['work', '1', ['work'], 1]) {
				if (typeof value === 'string' && TAKES_WHOLE_NAME.has(`${grammar} ${name}`)) {
					expect(() => builder(value), `${name}(${JSON.stringify(value)})`).toThrow('takes a name with');
					continue;
				}
				expect(rendered(() => builder(value)), `${name}(${JSON.stringify(value)})`).toEqual(rendered(() => builder({ [key]: value })));
				const built = outcomeOf(() => builder({ [key]: value })) as { readonly built?: ReturnType<typeof builder> };
				if (built.built === undefined || 'refused' in (rendered(() => built.built) as object)) continue;
				expect(builder(built.built), `${name} of its own node`).toBe(built.built);
				const held = built.built[key]!();
				expect(rendered(() => builder(held)), `${name} of a node`).toEqual(rendered(() => builder({ [key]: held })));
			}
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
