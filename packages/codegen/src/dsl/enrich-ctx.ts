import type { Rule } from '@semmetree/model/rule';
import type { RuntimeRule } from '@semmetree/model/runtime-shapes';
import { ruleListParts, type RuleListEntry, type SymbolSource } from './rule-patterns.ts';
import { isParserHiddenName } from '@semmetree/model/rule-patterns';
import { predictedSymbolSourceOf } from './symbol-table.ts';
import { EnrichShapeLog } from './enrich-shapes.ts';

export interface EnrichCtxInit {
	readonly rulesBag: Record<string, Rule>;
	readonly supertypeNames: ReadonlySet<string>;
	readonly externals: readonly RuleListEntry[];
	readonly sentinels: ReadonlySet<string>;
	readonly zeroWidth: ReadonlySet<string>;
	readonly inline: ReadonlySet<string>;
	readonly extras: readonly RuleListEntry[];
	readonly word: string | null;
	readonly wordMatcher: RegExp | undefined;
	readonly authoredGroupBodies: readonly RuntimeRule[];
	readonly priorOrigins: ReadonlyMap<string, EnrichRuleOrigin>;
}

export function enrichSymbolSource(init: EnrichCtxInit, rules: Readonly<Record<string, Rule>>): SymbolSource {
	const bodilessVisibleExternals = ruleListParts(init.externals).names.filter(
		(name) => !isParserHiddenName(name) && !(name in rules)
	);
	return predictedSymbolSourceOf({
		rules,
		externals: init.externals,
		extras: init.extras,
		supertypes: [...init.supertypeNames],
		inline: [...init.inline],
		word: init.word,
		visibleAs: Object.fromEntries(bodilessVisibleExternals.map((name) => [name, name]))
	});
}

export type EnrichMintKind = 'keyword' | 'hidden-subsequence' | 'visible-subsequence' | 'literal-alias-storage' | 'field-enum' | 'whitespace';

export type OwnedMintKind = 'hidden-subsequence' | 'visible-subsequence' | 'field-enum';

export type EnrichRuleOrigin =
	| { readonly kind: Exclude<EnrichMintKind, OwnedMintKind> }
	| { readonly kind: OwnedMintKind; readonly owners: readonly string[] }
	| { readonly kind: 'promoted-group'; readonly visibleName: string }
	| { readonly kind: 'element-supertype'; readonly slot: string; readonly authoredSlot: boolean }
	| { readonly kind: 'text'; readonly owners: readonly string[] };

export function recordMintOwner(origins: Map<string, EnrichRuleOrigin>, name: string, kind: OwnedMintKind, owner: string): void {
	const prior = origins.get(name);
	origins.set(name, { kind, owners: withOwner(prior?.kind === kind ? prior.owners : [], owner) });
}

export function withOwner(owners: readonly string[], owner: string): readonly string[] {
	return owners.includes(owner) ? owners : [...owners, owner];
}

export function mintOwnersOf(origin: EnrichRuleOrigin): readonly string[] {
	switch (origin.kind) {
		case 'hidden-subsequence':
		case 'visible-subsequence':
		case 'field-enum':
			return origin.owners;
		default:
			return [];
	}
}

export interface LiftCopy {
	readonly lift: string;
	readonly holder: string;
}

export function withLiftCopies(origins: ReadonlyMap<string, EnrichRuleOrigin>, copies: ReadonlyMap<string, LiftCopy>): ReadonlyMap<string, EnrichRuleOrigin> {
	const all = new Map(origins);
	for (const [name, { lift, holder }] of copies) {
		const origin = all.get(lift);
		if (origin !== undefined) all.set(name, 'owners' in origin ? { ...origin, owners: [holder] } : origin);
	}
	return all;
}

export function isMintOrigin(origin: EnrichRuleOrigin): boolean {
	return origin.kind !== 'promoted-group';
}

export interface ClauseHoistState {
	readonly separatedListNameCounts: ReadonlyMap<string, number>;
	readonly hiddenListPromotionNames: Map<string, string>;
	readonly ownerPrefixedListSlots: Map<string, string>;
}

interface EnrichCtxFields extends EnrichCtxInit {
	readonly sourceSymbols: SymbolSource;
	readonly kwRules: Record<string, Rule>;
	readonly clauseGroupRules: Record<string, Rule>;
	readonly clauseDedupeMap: Record<string, string>;
	readonly heldClauseDedupeMap: Record<string, string>;
	readonly groupDedupeMap: Record<string, string>;
	readonly ruleOrigins: Map<string, EnrichRuleOrigin>;
	readonly isTextToken: (name: string) => boolean;
	readonly isPriorMint: (name: string) => boolean;
	readonly hoist: ClauseHoistState | undefined;
	readonly shapes: EnrichShapeLog;
}

export class EnrichCtx implements EnrichCtxFields {
	readonly rulesBag: Record<string, Rule>;
	readonly supertypeNames: ReadonlySet<string>;
	readonly externals: readonly RuleListEntry[];
	readonly sentinels: ReadonlySet<string>;
	readonly zeroWidth: ReadonlySet<string>;
	readonly inline: ReadonlySet<string>;
	readonly extras: readonly RuleListEntry[];
	readonly word: string | null;
	readonly wordMatcher: RegExp | undefined;
	readonly authoredGroupBodies: readonly RuntimeRule[];
	readonly sourceSymbols: SymbolSource;
	readonly kwRules: Record<string, Rule>;
	readonly clauseGroupRules: Record<string, Rule>;
	readonly clauseDedupeMap: Record<string, string>;
	readonly heldClauseDedupeMap: Record<string, string>;
	readonly groupDedupeMap: Record<string, string>;
	readonly ruleOrigins: Map<string, EnrichRuleOrigin>;
	readonly priorOrigins: ReadonlyMap<string, EnrichRuleOrigin>;
	readonly isTextToken: (name: string) => boolean;
	readonly isPriorMint: (name: string) => boolean;
	readonly hoist: ClauseHoistState | undefined;
	readonly shapes: EnrichShapeLog;

	private constructor(fields: EnrichCtxFields) {
		this.rulesBag = fields.rulesBag;
		this.supertypeNames = fields.supertypeNames;
		this.externals = fields.externals;
		this.sentinels = fields.sentinels;
		this.zeroWidth = fields.zeroWidth;
		this.inline = fields.inline;
		this.extras = fields.extras;
		this.word = fields.word;
		this.wordMatcher = fields.wordMatcher;
		this.authoredGroupBodies = fields.authoredGroupBodies;
		this.sourceSymbols = fields.sourceSymbols;
		this.kwRules = fields.kwRules;
		this.clauseGroupRules = fields.clauseGroupRules;
		this.clauseDedupeMap = fields.clauseDedupeMap;
		this.heldClauseDedupeMap = fields.heldClauseDedupeMap;
		this.groupDedupeMap = fields.groupDedupeMap;
		this.ruleOrigins = fields.ruleOrigins;
		this.priorOrigins = fields.priorOrigins;
		this.isTextToken = fields.isTextToken;
		this.isPriorMint = fields.isPriorMint;
		this.hoist = fields.hoist;
		this.shapes = fields.shapes;
	}

	static create(init: EnrichCtxInit): EnrichCtx {
		return new EnrichCtx({
			...init,
			sourceSymbols: enrichSymbolSource(init, init.rulesBag),
			kwRules: {},
			clauseGroupRules: {},
			clauseDedupeMap: {},
			heldClauseDedupeMap: {},
			groupDedupeMap: {},
			ruleOrigins: new Map(init.priorOrigins),
			isTextToken: (name) => init.priorOrigins.get(name)?.kind === 'text',
			isPriorMint: (name) => {
				const origin = init.priorOrigins.get(name);
				return origin !== undefined && isMintOrigin(origin);
			},
			hoist: undefined,
			shapes: new EnrichShapeLog()
		});
	}

	withHoist(hoist: ClauseHoistState): EnrichCtx {
		return new EnrichCtx({ ...this, hoist });
	}

	insideField(): EnrichCtx {
		return new EnrichCtx({ ...this, clauseDedupeMap: this.heldClauseDedupeMap });
	}

	withSupertypes(names: Iterable<string>): EnrichCtx {
		return new EnrichCtx({ ...this, supertypeNames: new Set([...this.supertypeNames, ...names]) });
	}
}
