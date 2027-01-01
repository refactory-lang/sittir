import { RuleWalker } from '../rule-walker.ts';
import { readAnnotations } from '@semmetree/model/annotations';
import type { AnyRule } from '@semmetree/model/rule';
import { upstreamConflictSets, upstreamSymbolNames } from './wire.ts';
import { liftRenames, type LiftName } from './lift-names.ts';
import type { ConflictResolutionRecord } from '@semmetree/model/conflict-resolutions';
import { baseRulesOf } from '../shared.ts';
import { sourceChain } from '../conflict-resolutions.ts';

export interface DerivationRecords {
	readonly upstreamConflicts: readonly (readonly string[])[];
	readonly sourceEdges: Readonly<Record<string, string>>;
	readonly resolutions: readonly ConflictResolutionRecord[];
	readonly boundResolutions: readonly ConflictResolutionRecord[];
	readonly conflictsAuthored: boolean;
	readonly upstreamDynamicPrecedence: Readonly<Record<string, readonly number[]>>;
	readonly dynamicPrecedence: Readonly<Record<string, readonly number[]>>;
}

export interface ConflictConfig {
	readonly resolutions: readonly ConflictResolutionRecord[];
	readonly boundResolutions: readonly ConflictResolutionRecord[];
	readonly conflictsAuthored: boolean;
}

function variantEdgesOf(rules: Readonly<Record<string, AnyRule>>): Map<string, string> {
	const walker = new RuleWalker(rules);
	const edges = new Map<string, string>();
	for (const rule of Object.values(rules)) {
		walker.fold(rule, edges, (acc, node) => {
			if (node.type === 'SYMBOL' && typeof readAnnotations(node)?.variantOf === 'string') acc.set(node.name, readAnnotations(node)!.variantOf!);
			return acc;
		});
	}
	return edges;
}

function dynamicPrecedenceOf(rules: Readonly<Record<string, AnyRule>>): Record<string, number[]> {
	const walker = new RuleWalker(rules);
	const values: Record<string, number[]> = {};
	for (const [name, rule] of Object.entries(rules)) {
		const found = walker.fold(rule, [] as number[], (acc, node) => (node.type === 'PREC_DYNAMIC' ? [...acc, node.value] : acc));
		if (found.length > 0) values[name] = found;
	}
	return values;
}

export interface SourceDynamicPrecedence {
	readonly upstream: readonly number[];
	readonly landed: readonly number[];
	readonly landedIn: readonly string[];
}

const sortedValues = (values: readonly number[]): number[] => [...values].sort((left, right) => left - right);

export function dynamicPrecedenceBySource(records: DerivationRecords): ReadonlyMap<string, SourceDynamicPrecedence> {
	const landedBySource = new Map<string, { values: number[]; rules: string[] }>();
	for (const [name, values] of Object.entries(records.dynamicPrecedence)) {
		const chain = sourceChain(name, records.sourceEdges);
		const source = chain[chain.length - 1]!;
		const landed = landedBySource.get(source) ?? { values: [], rules: [] };
		landed.values.push(...values);
		landed.rules.push(name);
		landedBySource.set(source, landed);
	}
	const rules = [...new Set([...Object.keys(records.upstreamDynamicPrecedence), ...landedBySource.keys()])].sort();
	return new Map(
		rules.map((rule) => {
			const landed = landedBySource.get(rule) ?? { values: [], rules: [] };
			return [rule, { upstream: sortedValues(records.upstreamDynamicPrecedence[rule] ?? []), landed: sortedValues(landed.values), landedIn: [...landed.rules].sort() }];
		})
	);
}

export interface DerivationCtx {
	readonly upstream: unknown;
	readonly liftNames: ReadonlyMap<string, LiftName> | undefined;
	readonly conflicts: ConflictConfig;
}

export function derivationRecordsOf(rules: Readonly<Record<string, AnyRule>>, ctx: DerivationCtx): DerivationRecords {
	const upstreamSymbols = upstreamSymbolNames(ctx.upstream);
	const edges = new Map<string, string>();
	for (const [oldName, newName] of liftRenames(ctx.liftNames)) {
		if (oldName !== newName && !upstreamSymbols.has(newName)) edges.set(newName, oldName);
	}
	for (const [name, owner] of variantEdgesOf(rules)) {
		if (name !== owner && !upstreamSymbols.has(name)) edges.set(name, owner);
	}
	return {
		upstreamConflicts: upstreamConflictSets(ctx.upstream),
		sourceEdges: Object.fromEntries(edges),
		...ctx.conflicts,
		upstreamDynamicPrecedence: dynamicPrecedenceOf(baseRulesOf<AnyRule>(ctx.upstream) ?? {}),
		dynamicPrecedence: dynamicPrecedenceOf(rules)
	};
}
