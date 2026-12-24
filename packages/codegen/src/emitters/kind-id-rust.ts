import { rustStringLiteral } from '../util/string-literal.ts';
import type { NodeMap } from '../compiler/types.ts';
import { parserTablesHeader } from '../util/generated-source.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import type { KindIdsEmitInput } from './inputs/id-tables.ts';
import { errorKindEntry, findKindEntryForLiteral } from './kind-discriminant.ts';
import { collectKindEntries, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { toScreamingSnakeCase } from '../compiler/model/casing.ts';
import { ERROR_KIND_ID } from '@sittir/model/error-kind';
import { findEntryForKindName, treeNameOf } from '@sittir/model/symbol-table';
import { depthMembersOf } from '../compiler/model/layout-kinds.ts';
import { layoutMemberKindIds, elementWrapperKindIds, listKindIds, rootKindIds, unitKindIds } from './wrap.ts';
import { innerRegions, namedExtras, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { displayClaimedIds } from './node-projection.ts';
import { relaxedWordTexts } from '../compiler/model/reserved-wordsets.ts';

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

export function shownFolds(folds: TokenFolds, nodeMap: NodeMap, entries: readonly KindEnumEntry[]): TokenFolds {
	const relaxed = relaxedWordTokenIds(nodeMap, entries);
	const word = nodeMap.word === null || nodeMap.word === undefined ? undefined : findEntryForKindName(entries, nodeMap.word)?.id;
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
	const folded = ascending(folds.keys()).flatMap((display) => {
		const grammarIds = claims.has(display) ? [] : ascending(foldedTokens(folds, display, ctx.entries, nodeMap));
		return grammarIds.length === 0 ? [] : [{ display, grammarIds }];
	});
	return {
		claimed,
		folded,
		of: (grammar, display) => (claims.has(display) || folded.some((arm) => arm.display === display && arm.grammarIds.includes(grammar)) ? display : grammar)
	};
}

function idPattern(ids: readonly number[]): string {
	const runs: [number, number][] = [];
	for (const id of ids) {
		const run = runs.at(-1);
		if (run !== undefined && id === run[1] + 1) run[1] = id;
		else runs.push([id, id]);
	}
	return runs.flatMap(([from, to]) => (to - from > 1 ? [`${from}..=${to}`] : from === to ? [`${from}`] : [`${from}`, `${to}`])).join(' | ');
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

export function kindIdsText(input: KindIdsEmitInput): string {
	const { grammar, surface, claimed, folded } = input;

	const lines: string[] = [
		parserTablesHeader(grammar),
		`// Per-kind numeric ID constants matching the TS-side \`TSKindId\` enum.`,
		`//`,
		`// IDs come from \`enum ts_symbol_identifiers\` in parser.c (KindID`,
		`// runtime migration design, 2026-04-30). Use these constants when`,
		`// matching on \`KindId\` values; the inner u16 is the parser.c-derived`,
		`// symbol id.`,
		``,
		`use ::sittir_core::types::KindId;`,
		``
	];

	for (const { name, id } of input.kinds) lines.push(`pub const ${name}: KindId = KindId(${id});`);
	lines.push('');
	lines.push(`const _: () = assert!(${input.errorConstant}.get() == KindId::ERROR.get());`);
	lines.push('');
	lines.push(`/// The surface kinds: list kinds, whose items the surface exposes in their place, the wrappers a list seats around each element, which expose the element in their place, unit kinds, which it exposes as a kind id, the extras that are layout members, which it assigns as layout, the depth members a layout run's excess indentation reads as, the kinds a row holds that have an inner side, their own template's or that of the kind they show as, and whether the grammar has trivia that isn't whitespace.`);
	lines.push(`pub const SURFACE_KINDS: ::sittir_core::trivia_table::SurfaceKinds = ::sittir_core::trivia_table::SurfaceKinds {`);
	const kindIds = (ids: readonly number[]): string => ids.map((id) => `KindId(${id})`).join(', ');
	lines.push(`    lists: &[${kindIds(surface.lists)}],`);
	lines.push(`    wrappers: &[${kindIds(surface.wrappers)}],`);
	lines.push(`    units: &[${kindIds(surface.units)}],`);
	lines.push(`    layout: &[${kindIds(surface.layout)}],`);
	lines.push(`    indent: KindId(${surface.indent}),`, `    dedent: KindId(${surface.dedent}),`);
	lines.push(`    inner: &[${kindIds(surface.inner)}],`);
	lines.push(`    named_extras: ${surface.namedExtras},`);
	lines.push(`};`);
	lines.push('');
	lines.push(`/// The grammar's root kinds: a render whose root is one of them is a document.`);
	lines.push(`pub const ROOT_KINDS: &[KindId] = &[${kindIds(input.roots)}];`);

	lines.push('');
	lines.push(`/// The kind a node with this grammar id and display id stamps: the display id where the grammar claims the node by it, or where the node is a token the display id folds (a keyword relaxed into its word rule among them), the grammar id everywhere else (\`ReadCtx::decided_kind\`).`);
	lines.push(`#[must_use]`);
	if (claimed.length === 0 && folded.length === 0) {
		lines.push(`pub fn decided_kind(grammar: KindId, _display: KindId) -> KindId {`);
		lines.push(`    grammar`);
	} else {
		lines.push(`pub fn decided_kind(grammar: KindId, display: KindId) -> KindId {`);
		lines.push(`    match (grammar.0, display.0) {`);
		if (claimed.length > 0) lines.push(`        (_, ${idPattern(claimed)}) => display,`);
		for (const { display, grammarIds } of folded) lines.push(`        (${idPattern(grammarIds)}, ${display}) => display,`);
		lines.push(`        _ => grammar,`);
		lines.push(`    }`);
	}
	lines.push(`}`);
	lines.push('');
	lines.push(`/// Map a \`KindId\` back to its grammar kind string for diagnostics.`);
	lines.push(`/// Returns \`"<unknown>"\` for ids not in this grammar's symbol table.`);
	lines.push(`#[must_use]`);
	lines.push(`pub fn kind_name_from_id(id: KindId) -> &'static str {`);
	lines.push(`    match id.0 {`);
	for (const { id, shown, kind } of input.names) lines.push(`        ${id} => ${rustStringLiteral(shown)}, // ${rustStringLiteral(kind)}`);
	lines.push(`        _ => "<unknown>",`);
	lines.push(`    }`);
	lines.push(`}`);

	lines.push('');

	return lines.join('\n');
}

export function emitKindIdRust(config: EmitKindIdRustConfig): string {
	return kindIdsText(kindIdsEmitInput(config));
}
