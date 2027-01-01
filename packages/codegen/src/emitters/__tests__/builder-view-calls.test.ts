import { describe, expect, it } from 'vitest';
import { FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import { buildRuleCatalog } from '../../compiler/rule-catalog.ts';
import type { RawGrammar } from '../../compiler/types.ts';
import { assemblePredicted, rawIdTablesOf, withFixtureLexicalRanks } from '../../__tests__/helpers/linked.ts';
import { FactoryEmitter } from '../factories.ts';
import { WrapEmitter } from '../wrap.ts';

const named = (name: string) => ({ type: FIELD, name, content: { type: SYMBOL, name: 'name' } });

function emitters(builtViews?: () => ReadonlyMap<number, string>): { readonly factories: FactoryEmitter; readonly wrap: WrapEmitter } {
	const { rules, ruleCatalog } = buildRuleCatalog({
		pair: { type: SEQ, members: [named('key'), { type: STRING, value: ':' }, named('value')] },
		name: { type: PATTERN, value: '[a-z]+' }
	} as never);
	const raw: RawGrammar = { name: 'synth', fileTypes: [], rules, ruleCatalog, evaluateSynthesized: new Set<string>(), extras: [], externals: [], supertypes: [], factoryInline: [], inline: [], conflicts: [], precedences: [], word: null, wordMatcher: undefined, references: [] };
	const { nodeMap, generatedIdTables } = assemblePredicted(raw, withFixtureLexicalRanks(rawIdTablesOf(raw)));
	const factories = new FactoryEmitter({ grammar: 'synth', nodeMap, generatedIdTables });
	const wrap = new WrapEmitter({ grammar: 'synth', nodeMap, generatedIdTables, rootKind: 'pair', settersOf: (kind) => factories.settersOf(kind), builtViews: builtViews ?? (() => factories.builtRecordViews()) });
	for (const [kind, node] of nodeMap.nodes) {
		factories.dispatchNode(kind, node);
		wrap.dispatchNode(kind, node);
	}
	return { factories, wrap };
}

describe('a record builder and its view', () => {
	it('calls the view of its kind, which records/views.ts exports', () => {
		const { factories, wrap } = emitters();
		const records = factories.finalizeRecords();
		expect(records).toContain("import { viewPair } from './views.js';");
		expect(records).toContain('arena.viewAs(record, viewPair)');
		expect(wrap.finalize()).toContain('export { viewPair };');
	});

	it('is refused when the views show its kind with another function', () => {
		const other = new Map([...emitters().factories.builtRecordViews()].map(([kindId]) => [kindId, 'viewOther']));
		const { factories, wrap } = emitters(() => other);
		factories.finalizeRecords();
		expect(() => wrap.finalize()).toThrow('with viewOther');
	});
});
