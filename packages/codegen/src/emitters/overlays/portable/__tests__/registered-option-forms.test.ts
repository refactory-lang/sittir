import { stampConfigFacts } from '../../../../compiler/model/node-map.ts';
import { describe, expect, it } from 'vitest';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '../../../../types/rule-types.ts';
import { buildUnsurfacedNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { collectSitePreferences, registerOptions } from '../../../../compiler/model/site-preferences.ts';
import { preference } from '../../../../dsl/primitives/preference.ts';
import { deriveSurface } from '../../../../compiler/model/surface.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const choice = (...members: readonly unknown[]) => ({ type: CHOICE, members });
const repeat = (content: unknown) => ({ type: REPEAT, content });

const RULES = {
	program: repeat(sym('exporting')),
	exporting: seq(str('export'), field('body', choice(sym('func'), sym('valued')))),
	func: seq(str('fn'), field('name', sym('identifier'))),
	valued: seq(field('value', sym('identifier')), field('terminator', choice(str(';'), str('!')))),
	identifier: { type: PATTERN, value: '[a-z]+' }
} as never;

const CLAIMS = ['(exporting) @statement.export', '(exporting body: (func) @declaration)', '(exporting body: (valued value: (_) @value))'];

const portableOf = async () => {
	const unsurfaced = buildUnsurfacedNodeMap(RULES);
	const { nodeMap, generatedIdTables } = unsurfaced;
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const config = { nodeMap, kindEntries, options: { valued: { 'terminator:': preference(';') } } as never };
	registerOptions(config);
	collectSitePreferences(config);
	stampConfigFacts(nodeMap.nodes.values());
	deriveSurface(unsurfaced);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings(CLAIMS.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	return { model, portable: emitPortable(input, nodeMap, kindEntries, new Map()) };
};

describe('a registered option on one form of a holder slot', () => {
	it('does not tell that form from its siblings, so a route through the form keeps its slot', async () => {
		const { model, portable } = await portableOf();
		expect(model.get('valued')?.slots.find((slot) => slot.name === 'terminator')).toMatchObject({ required: true, registered: true });
		const [arm, ...more] = portable.emit.table.paths['statement.export']?.arms ?? [];
		expect(more).toEqual([]);
		expect(arm?.slots.map((slot) => slot.name).sort()).toEqual(['declaration', 'value']);
		expect(arm?.when).toEqual([]);
	});
});
