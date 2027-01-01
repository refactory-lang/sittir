import { describe, expect, it } from 'vitest';
import { CHOICE, FIELD, OPTIONAL, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types';
import { makeAnnotations } from '../../../../dsl/annotations.ts';
import { buildNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const choice = (...members: readonly unknown[]) => ({ type: CHOICE, members });
const optional = (content: unknown) => ({ type: OPTIONAL, content });
const repeat = (content: unknown) => ({ type: REPEAT, content });

const armsWith = async (form: object, claims = ['(ambient (_) @body)', '(block) @statement.block']) => {
	const rules = {
		program: repeat(sym('ambient')),
		ambient: seq(str('declare'), choice(sym('binding'), { ...sym('ambient_form'), annotations: makeAnnotations({ variant: 'form', variantOf: 'ambient' }) })),
		ambient_form: { ...form, annotations: makeAnnotations({ hoisted: true, variant: 'form', variantOf: 'ambient' }) },
		binding: seq(str('let'), field('name', sym('identifier')), field('body', sym('block'))),
		block: seq(str('{'), repeat(sym('identifier')), str('}')),
		identifier: { type: PATTERN, value: '[a-z]+' }
	} as never;
	const { nodeMap, generatedIdTables } = buildNodeMap(rules);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules, supertypes: [] });
	const bindings = await readBindings(['(ambient) @declaration.ambient', ...claims, '(binding) @declaration.variable', '(binding name: (_) @name)'].join('\n'));
	const { emit } = emitPortable({ grammar: 'g', bindings, model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY }, nodeMap, collectKindEntries(nodeMap, generatedIdTables), new Map());
	return emit.table.paths['declaration.ambient']!.arms.map(({ presets, when, slots }) => ({ presets: presets.map(({ steps }) => steps.map(({ builder }) => builder)), when, body: slots.filter(({ name }) => name === 'body').length }));
};

describe('the arm of a form that builds from nothing', () => {
	it("isn't given to a form whose required slot one of the path's own slots fills, though the slot has an empty default", async () => {
		const arms = await armsWith(seq(str('global'), field('body', sym('block'))));
		expect(arms.map(({ presets }) => presets)).toEqual([[]]);
		expect(arms.map(({ when }) => when)).toEqual([[{ absent: [], required: ['body'] }]]);
	});

	it('is not given to that form either where the slot is claimed inside the form', async () => {
		const arms = await armsWith(seq(str('global'), field('body', sym('block'))), ['(ambient (ambient_form body: (_) @body))', '(block) @statement.block']);
		expect(arms.map(({ presets }) => presets)).toEqual([[]]);
	});

	it("is given to a form whose required slot the path's slots reach only through a list that may be empty, a slot of the holder's own included", async () => {
		const own = await armsWith(seq(str('global'), field('body', sym('block'))), ['(ambient (_) @body)']);
		expect(own.map(({ presets }) => presets)).toEqual([[['ambient.form']], []]);
	});

	it("is given to a form whose required slot the path's slots reach only through a list that may be empty", async () => {
		const arms = await armsWith(seq(str('global'), field('body', sym('block'))), ['(ambient (ambient_form body: (block (identifier) @names)))']);
		expect(arms.map(({ presets }) => presets)).toEqual([[['ambient.form']], []]);
	});

	it('is given to a form with no slots', async () => {
		const arms = await armsWith(seq(str('global'), str('none')));
		expect(arms.map(({ presets }) => presets)).toEqual([[['ambient.form']], []]);
		expect(arms.map(({ when }) => when)).toEqual([[{ absent: ['body'], required: [] }], [{ absent: [], required: ['body'] }]]);
	});

	it("is given to a form whose optional slot one of the path's own slots fills", async () => {
		const arms = await armsWith(seq(str('global'), optional(field('body', sym('block')))));
		expect(arms.map(({ presets }) => presets)).toEqual([[['ambient.form']], []]);
	});
});
