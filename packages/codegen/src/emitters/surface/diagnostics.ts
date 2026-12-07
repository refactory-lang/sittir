import type { Compilation } from '../../compiler/compile.ts';
import { blockedRecords, expectationsInEitherSpelling, withoutOrphanedGroups } from '../../compiler/diagnostics/grammar-diagnostics.ts';
import type { LinkedGrammar, NodeMap, RawGrammar } from '../../compiler/types.ts';
import { ruleListParts } from '../../dsl/rule-patterns.ts';
import { externalsReadAs } from '../../dsl/wire/render-as-visibility.ts';
import type { GrammarDiagnostic } from '../../types/diagnostics.ts';
import { textlessLeafKinds } from '../built-from-text.ts';
import { collectKindEntries } from '../kind-discriminant.ts';
import { deriveSurface, surfaceDerived } from './surface.ts';

function externalsReadAsOf(raw: RawGrammar): (kind: string) => readonly string[] {
	const externals = new Set(ruleListParts(raw.externals ?? []).names);
	const sites = raw.upstreamAliasSites ?? [];
	const visibleAs = raw.visibleAs ?? {};
	return (kind) => externalsReadAs(kind, { externals, sites, visibleAs });
}

export function renderAsEntryRecords(nodeMap: NodeMap, linked: LinkedGrammar, raw: RawGrammar): GrammarDiagnostic[] {
	const externalsOf = externalsReadAsOf(raw);
	return withoutOrphanedGroups(
		raw,
		textlessLeafKinds(nodeMap, collectKindEntries(nodeMap, linked.generatedIdTables)).flatMap((kind) =>
			externalsOf(kind).map((external) => ({
				scope: 'grammar' as const,
				code: 'render-as-entry-missing',
				severity: 'error' as const,
				grammar: raw.name,
				ownerKind: external,
				message:
					external === kind
						? `'${external}' is an external scanner token with a factory and no text shape`
						: `'${external}' is an external scanner token, read as '${kind}', with a factory and no text shape`,
				proposal: `Give '${external}' a renderAs: entry in grammar.sittir.ts: renderAs: ($) => ({ ${external}: <the text it renders and reads as> }).`,
				canProceed: false,
				details: { kind, external }
			}))
		)
	);
}

export interface SurfacedCompilation {
	readonly compilation: Compilation;
	readonly blocked: readonly GrammarDiagnostic[];
}

export function surfaceCompilation(compilation: Compilation, allowDiagnostics?: ReadonlySet<string>): SurfacedCompilation {
	if (surfaceDerived(compilation.nodeMap)) return { compilation, blocked: [] };
	deriveSurface(compilation);
	const records = renderAsEntryRecords(compilation.nodeMap, compilation.linked, compilation.evaluated);
	if (records.length === 0) return { compilation, blocked: [] };
	const at = compilation.surfacedCompilerAt;
	const grammarDiagnostics = [...compilation.grammarDiagnostics.slice(0, at), ...records, ...compilation.grammarDiagnostics.slice(at)];
	return {
		compilation: { ...compilation, grammarDiagnostics },
		blocked: blockedRecords(records, expectationsInEitherSpelling(compilation.evaluated), allowDiagnostics)
	};
}
