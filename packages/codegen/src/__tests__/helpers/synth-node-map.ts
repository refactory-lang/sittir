import type { Rule } from '@semmetree/model/rule';
import type { RawGrammar } from '../../compiler/types.ts';
import { assemblePredicted, assembleUnsurfaced } from './linked.ts';
import type { NodeMapWithIdTables } from './node-map-fixtures.ts';

type SynthLists = { readonly supertypes?: readonly string[]; readonly inline?: readonly string[]; readonly splitFrom?: Readonly<Record<string, string>> };

export function buildNodeMap(rules: Record<string, Rule<'evaluate'>>, lists: SynthLists = {}): NodeMapWithIdTables {
	return assemblePredicted(synthGrammar(rules, lists));
}

export function buildUnsurfacedNodeMap(rules: Record<string, Rule<'evaluate'>>, lists: SynthLists = {}): NodeMapWithIdTables {
	return assembleUnsurfaced(synthGrammar(rules, lists));
}

function synthGrammar(rules: Record<string, Rule<'evaluate'>>, lists: SynthLists): RawGrammar {
	return {
		name: 'synth',
		fileTypes: [],
		rules,
		ruleCatalog: { byId: new Map(), rootsByKind: new Map(), classificationById: new Map() },
		evaluateSynthesized: new Set<string>(),
		extras: [],
		externals: [],
		supertypes: [...(lists.supertypes ?? [])],
		factoryInline: [],
		inline: [...(lists.inline ?? [])],
		conflicts: [],
		precedences: [],
		word: null,
		wordMatcher: undefined,
		references: [],
		...(lists.splitFrom === undefined ? {} : { splitFrom: lists.splitFrom })
	};
}
