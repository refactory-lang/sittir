import type { NodeMap } from '../compiler/types.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import type { KindIdsEmitInput } from './inputs/id-tables.ts';
import { errorKindEntry, findKindEntryForLiteral } from './kind-discriminant.ts';
import { collectKindEntries, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { toScreamingSnakeCase } from '../compiler/model/casing.ts';
import { ERROR_KIND_ID } from '@semmetree/model/error-kind';
import { findEntryForKindName, treeNameOf } from '@semmetree/model/symbol-table';
import { depthMembersOf } from '../compiler/model/layout-kinds.ts';
import { layoutMemberKindIds, elementWrapperKindIds, listKindIds, rootKindIds, unitKindIds } from './wrap.ts';
import { innerRegions, namedExtras, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { displayClaimedIds } from './node-projection.ts';
import { relaxedTokensOf, relaxedWordTexts } from '../compiler/model/reserved-wordsets.ts';

export interface EmitKindIdRustConfig extends InnerSideCtx {
	grammar: string;
	generatedIdTables: GeneratedIdTables;
}

export function kindConstName(entry: { readonly member: string; readonly kind: string }): string {
	return toScreamingSnakeCase(entry.member, entry.kind);
}

export interface KindConstant {
	readonly name: string;
	readonly id: number;
}

export function kindConstants(
	entries: readonly { readonly member: string; readonly kind: string; readonly id: number; readonly parseId?: number; readonly parseName?: string }[]
): readonly KindConstant[] {
	const constants: KindConstant[] = entries.map((entry) => ({ name: kindConstName(entry), id: entry.id }));
	const names = new Set(constants.map((constant) => constant.name));
	const ids = new Set(constants.map((constant) => constant.id));
	for (const entry of entries) {
		if (entry.parseId === undefined || entry.parseName === undefined || ids.has(entry.parseId)) continue;
		const name = toScreamingSnakeCase(entry.parseName, entry.parseName);
		if (names.has(name)) {
			throw new Error(`kind_ids.rs: the alias '${entry.parseName}' (kind ${entry.parseId}) would take the constant ${name}, which another kind already has`);
		}
		names.add(name);
		ids.add(entry.parseId);
		constants.push({ name, id: entry.parseId });
	}
	return constants;
}

export const UNIT_KIND_BITS = 14;

function refuseKindsPastUnitCell(constants: readonly KindConstant[]): void {
	const largest = Math.max(0, ...constants.flatMap(({ id }) => (id === ERROR_KIND_ID ? [] : [id])));
	const bits = Math.ceil(Math.log2(largest + 2));
	if (bits > UNIT_KIND_BITS) {
		throw new Error(`kind_ids.rs: kind ${largest} needs ${bits} bits, past the ${UNIT_KIND_BITS} a unit cell holds its kind in`);
	}
}

export function relaxedWordTokenIds(nodeMap: NodeMap, entries: readonly KindEnumEntry[]): number[] {
	return relaxedWordTexts(nodeMap).flatMap((text) => {
		const entry = findKindEntryForLiteral(entries, text);
		return entry === undefined ? [] : [entry.id];
	});
}

export type TokenFolds = ReadonlyMap<number, readonly number[]>;

const wordIdOf = ({ word }: Pick<NodeMap, 'word'>, entries: readonly KindEnumEntry[]): number | undefined => (word === null || word === undefined ? undefined : findEntryForKindName(entries, word)?.id);

export function shownFolds(folds: TokenFolds, nodeMap: NodeMap, entries: readonly KindEnumEntry[]): TokenFolds {
	const relaxed = relaxedWordTokenIds(nodeMap, entries);
	const word = wordIdOf(nodeMap, entries);
	if (relaxed.length === 0 || word === undefined) return folds;
	return new Map(folds).set(word, [...new Set([...(folds.get(word) ?? []), ...relaxed])]);
}

export function foldedTokens(folds: TokenFolds, shown: number, entries: readonly KindEnumEntry[], nodeMap: Pick<NodeMap, 'nodes'>): number[] {
	return (folds.get(shown) ?? []).filter((raw) => {
		const entry = entries.find((row) => row.id === raw);
		return entry?.literalText !== undefined || (entry !== undefined && nodeMap.nodes.get(entry.kind)?.foldedInto !== undefined);
	});
}

export interface DecidedKindCtx {
	readonly entries: readonly KindEnumEntry[];
	readonly folds: TokenFolds;
}

export interface DecidedKinds {
	readonly claimed: readonly number[];
	readonly folded: readonly { readonly display: number; readonly grammarIds: readonly number[] }[];
	of(grammar: number, display: number): number;
}

function ascending(ids: Iterable<number>): number[] {
	return [...new Set(ids)].sort((x, y) => x - y);
}

export function decidedKindOf(nodeMap: NodeMap, ctx: DecidedKindCtx): DecidedKinds {
	const claimed = ascending(displayClaimedIds(nodeMap));
	const claims = new Set(claimed);
	const folds = shownFolds(ctx.folds, nodeMap, ctx.entries);
	const word = wordIdOf(nodeMap, ctx.entries);
	const wordTokens = word === undefined ? [] : relaxedTokensOf(nodeMap).flatMap((token) => findEntryForKindName(ctx.entries, token)?.id ?? []);
	const folded = ascending([...folds.keys(), ...(wordTokens.length === 0 ? [] : [word!])]).flatMap((display) => {
		const grammarIds = claims.has(display) ? [] : ascending([...foldedTokens(folds, display, ctx.entries, nodeMap), ...(display === word ? wordTokens : [])]);
		return grammarIds.length === 0 ? [] : [{ display, grammarIds }];
	});
	return {
		claimed,
		folded,
		of: (grammar, display) => (claims.has(display) || folded.some((arm) => arm.display === display && arm.grammarIds.includes(grammar)) ? display : grammar)
	};
}

export function kindIdsEmitInput(config: EmitKindIdRustConfig): KindIdsEmitInput {
	const { grammar, nodeMap, generatedIdTables } = config;
	const entries = collectKindEntries(nodeMap, generatedIdTables);
	const kinds = kindConstants(entries);
	refuseKindsPastUnitCell(kinds);
	const members = depthMembersOf(nodeMap);
	const [indent, dedent] = [members.indent, members.dedent].map((kind) => (kind === undefined ? 0 : (findEntryForKindName(entries, kind)?.id ?? 0)));
	const decided = decidedKindOf(nodeMap, { entries, folds: generatedIdTables.folds });
	const regions = innerRegions(config);
	const shownInside = entries.flatMap(({ id, parseId }) => (parseId !== undefined && regions.has(parseId) ? [decided.of(id, parseId)] : []));
	return {
		grammar,
		kinds,
		errorConstant: kindConstName(errorKindEntry(entries, `kind_ids.rs for ${grammar}`)),
		surface: {
			lists: listKindIds(nodeMap),
			wrappers: elementWrapperKindIds(nodeMap),
			units: unitKindIds(nodeMap),
			layout: layoutMemberKindIds(nodeMap),
			indent: indent!,
			dedent: dedent!,
			inner: ascending([...regions.keys(), ...shownInside]),
			namedExtras: namedExtras(nodeMap)
		},
		roots: rootKindIds(nodeMap),
		claimed: decided.claimed,
		folded: decided.folded,
		names: entries.flatMap((entry) => [
			{ id: entry.id, shown: treeNameOf(entry), kind: entry.kind },
			...(entry.parseId !== undefined && entry.parseId !== entry.id && entry.parseName !== undefined ? [{ id: entry.parseId, shown: entry.parseName, kind: entry.kind }] : [])
		])
	};
}
