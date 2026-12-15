import { stampConfigFacts } from '../../compiler/model/node-map.ts';
import { link, type LinkOptions } from '../../compiler/link.ts';
import { normalizeGrammar } from '../../compiler/normalize.ts';
import { assemble, AssembleCtx, type AssembledNodeMap } from '../../compiler/assemble.ts';
import { deriveSurface } from '../../compiler/model/surface.ts';
import { collectGrammarDiagnosticsForGrammar } from '../../compiler/diagnostics/grammar-diagnostics.ts';
import { collectGeneratedKindEntries, predictedIdTablesOf, predictedKindsOf, type GeneratedIdEntry, type GeneratedIdTables } from '../../dsl/symbol-table.ts';
import { registerOptions } from '../../compiler/model/site-preferences.ts';
import { stampDelimiterFacets } from '../../compiler/model/delimiter-facets.ts';
import { buildRuleCatalog } from '../../compiler/rule-catalog.ts';
import type { LinkedGrammar, RawGrammar } from '../../compiler/types.ts';
import type { NodeMapWithIdTables } from './node-map-fixtures.ts';

export function withPredictedKinds(raw: RawGrammar): RawGrammar {
	return { ...raw, predictedKinds: predictedKindsOf(raw) };
}

export function rawIdTablesOf(raw: RawGrammar): GeneratedIdTables {
	return predictedIdTablesOf(raw.predictedKinds === undefined ? withPredictedKinds(raw) : raw);
}

export function withFixtureLexicalRanks(tables: GeneratedIdTables): GeneratedIdTables {
	const rows = tables.kindIds as unknown as ReadonlyMap<string, GeneratedIdEntry>;
	return { ...tables, kindIds: new Map([...rows].map(([kind, row]) => [kind, { ...row, parser: row.parser && { ...row.parser, lexicalRank: row.id } }])) };
}

export function linkPredicted(
	raw: RawGrammar,
	options: Omit<LinkOptions, 'generatedIdTables'> & { readonly generatedIdTables?: GeneratedIdTables } = {}
): LinkedGrammar {
	return link(raw, { ...options, generatedIdTables: options.generatedIdTables ?? rawIdTablesOf(raw) });
}

export function assembleUnsurfaced(
	raw: RawGrammar,
	generatedIdTables?: GeneratedIdTables
): NodeMapWithIdTables & { readonly nodeMap: AssembledNodeMap } {
	const normalized = normalizeGrammar(linkPredicted(raw, { generatedIdTables }));
	const nodeMap = assemble(AssembleCtx.from(normalized));
	registerOptions({ nodeMap, kindEntries: collectGeneratedKindEntries(normalized.generatedIdTables), options: raw.options });
	stampDelimiterFacets(nodeMap);
	stampConfigFacts(nodeMap.nodes.values());
	return { nodeMap, generatedIdTables: normalized.generatedIdTables };
}

export function assemblePredicted(
	raw: RawGrammar,
	generatedIdTables?: GeneratedIdTables
): NodeMapWithIdTables & { readonly nodeMap: AssembledNodeMap } {
	const assembled = assembleUnsurfaced(raw, generatedIdTables);
	deriveSurface(assembled);
	return assembled;
}

export function diagnosePredicted(raw: RawGrammar): ReturnType<typeof collectGrammarDiagnosticsForGrammar> {
	return collectGrammarDiagnosticsForGrammar({ rawGrammar: raw, generatedIdTables: rawIdTablesOf(raw) });
}

export function predictedRawGrammarOf(rules: Record<string, unknown>, supertypes: string[] = []): RawGrammar {
	const { rules: catalogRules, ruleCatalog } = buildRuleCatalog(rules as never);
	return withPredictedKinds({
		name: 'synth',
		fileTypes: [],
		rules: catalogRules,
		ruleCatalog,
		evaluateSynthesized: new Set<string>(),
		extras: [],
		externals: [],
		supertypes,
		factoryInline: [],
		inline: [],
		conflicts: [],
		precedences: [],
		word: null,
		wordMatcher: undefined,
		references: []
	});
}
