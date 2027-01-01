import { describe, expect, it } from 'vitest';
import { PATTERN } from '@semmetree/model/rule-types'; // @rule-type-consts
import type { RawGrammar } from '../../compiler/types.ts';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { FactoryEmitter } from '../factories.ts';

const RAW: RawGrammar = {
	name: 'synth',
	fileTypes: [],
	rules: { name: { type: PATTERN, value: '[a-z]+' } },
	ruleCatalog: { byId: new Map(), rootsByKind: new Map(), classificationById: new Map() },
	evaluateSynthesized: new Set<string>(),
	extras: [],
	externals: [],
	supertypes: [],
	factoryInline: [],
	inline: [],
	conflicts: [],
	precedences: [],
	word: null,
	wordMatcher: undefined,
	references: []
};

function emitterOf(): FactoryEmitter {
	const { nodeMap, generatedIdTables } = assemblePredicted(RAW, withFixtureLexicalRanks(rawIdTablesOf(RAW)));
	const emitter = new FactoryEmitter({ grammar: 'synth', nodeMap, generatedIdTables });
	for (const [kind, node] of nodeMap.nodes) emitter.dispatchNode(kind, node);
	return emitter;
}

describe('the dispatching builders', () => {
	it('run the builder of that name in the module of the engine in scope', () => {
		const emitter = emitterOf();
		const text = emitter.finalizeDispatch(emitter.finalize());
		expect(text).toContain('export const buildName = /* @__PURE__ */ dispatched(() => builders().buildName);');
		expect(text).toContain("import type * as O from '../objects/build.js';");
	});

	it('are refused when arena storage lacks one', () => {
		expect(() => emitterOf().finalizeDispatch('export function buildName() {}\nexport function buildGhost() {}')).toThrow('arena storage has no builder for buildGhost');
	});

	it('are refused when the object module declares a constant of its own', () => {
		expect(() => emitterOf().finalizeDispatch('export const buildUnit = 1;')).toThrow('a builder constant factories/data.ts does not hold');
	});
});
