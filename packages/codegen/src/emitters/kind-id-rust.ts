import { rustStringLiteral } from '../util/string-literal.ts';
import type { NodeMap } from '../compiler/types.ts';
import { parserTablesHeader } from '../util/generated-source.ts';
import type { GeneratedIdTables } from '../dsl/symbol-table.ts';
import { collectKindEntries, errorKindEntry, findKindEntryForLiteral, type KindEnumEntry } from './kind-discriminant.ts';
import { toScreamingSnakeCase } from '../compiler/model/casing.ts';
import { ERROR_KIND_ID } from '@sittir/common/error-kind';
import { findEntryForKindName, treeNameOf } from '../dsl/symbol-table.ts';
import { depthMembersOf } from '../compiler/model/layout-kinds.ts';
import { layoutMemberKindIds, elementWrapperKindIds, listKindIds, rootKindIds, unitKindIds } from './wrap.ts';
import { innerRegions, namedExtras, type InnerSideCtx } from '../compiler/model/trivia.ts';
import { displayClaimedIds } from './node-projection.ts';
import { relaxedWordTexts } from '../compiler/model/reserved-wordsets.ts';
import { isFoldedCopy } from '../compiler/model/copy-folds.ts';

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

export function kindBitsOf(constants: readonly KindConstant[]): number {
	const largest = Math.max(0, ...constants.flatMap(({ id }) => (id === ERROR_KIND_ID ? [] : [id])));
	const bits = Math.ceil(Math.log2(largest + 2));
	if (bits > UNIT_KIND_BITS) {
		throw new Error(`kind_ids.rs: kind ${largest} needs ${bits} bits, past the ${UNIT_KIND_BITS} a unit cell holds its kind in`);
	}
	return bits;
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

export function copyFoldsOf(nodeMap: NodeMap): TokenFolds {
	const folds = new Map<number, number[]>();
	for (const fold of nodeMap.copyFolds?.values() ?? []) {
		if (!isFoldedCopy(fold)) continue;
		const display = nodeMap.nodes.get(fold.source)!.kindId!;
		folds.set(display, [...(folds.get(display) ?? []), fold.copyId]);
	}
	return folds;
}

export function foldedIds(folds: TokenFolds, nodeMap: NodeMap, shown: number, entries: readonly KindEnumEntry[]): number[] {
	return [...foldedTokens(folds, shown, entries, nodeMap), ...(copyFoldsOf(nodeMap).get(shown) ?? [])];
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
	const folded = ascending([...folds.keys(), ...copyFoldsOf(nodeMap).keys()]).flatMap((display) => {
		const grammarIds = claims.has(display) ? [] : ascending(foldedIds(folds, nodeMap, display, ctx.entries));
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

export function emitKindIdRust(config: EmitKindIdRustConfig): string {
	const { grammar, nodeMap, generatedIdTables } = config;
	const entries = collectKindEntries(nodeMap, generatedIdTables);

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

	const constants = kindConstants(entries);
	for (const { name, id } of constants) lines.push(`pub const ${name}: KindId = KindId(${id});`);
	lines.push('', `/// The bits a packed kind field takes: the least that holds every kind id below all-ones, which is \`ERROR\`.`);
	lines.push(`pub const KIND_BITS: u32 = ${kindBitsOf(constants)};`);
	const errorEntry = errorKindEntry(entries, `kind_ids.rs for ${grammar}`);
	lines.push(`const _: () = assert!(${kindConstName(errorEntry)}.get() == KindId::ERROR.get());`);
	lines.push('');
	lines.push(`/// The surface kinds: list kinds, whose items the surface exposes in their place, the wrappers a list seats around each element, which expose the element in their place, unit kinds, which it exposes as a kind id, the extras that are layout members, which it assigns as layout, the depth members a layout run's excess indentation reads as, the kinds a row holds that have an inner side, their own template's or that of the kind they show as, and whether the grammar has trivia that isn't whitespace.`);
	lines.push(`pub const SURFACE_KINDS: ::sittir_core::trivia_table::SurfaceKinds = ::sittir_core::trivia_table::SurfaceKinds {`);
	const kindIds = (ids: readonly number[]): string => ids.map((id) => `KindId(${id})`).join(', ');
	lines.push(`    lists: &[${kindIds(listKindIds(nodeMap))}],`);
	lines.push(`    wrappers: &[${kindIds(elementWrapperKindIds(nodeMap))}],`);
	lines.push(`    units: &[${kindIds(unitKindIds(nodeMap))}],`);
	lines.push(`    layout: &[${kindIds(layoutMemberKindIds(nodeMap))}],`);
	const members = depthMembersOf(nodeMap);
	const [indent, dedent] = [members.indent, members.dedent].map((kind) => (kind === undefined ? 0 : (findEntryForKindName(entries, kind)?.id ?? 0)));
	lines.push(`    indent: KindId(${indent}),`, `    dedent: KindId(${dedent}),`);
	const decided = decidedKindOf(nodeMap, { entries, folds: generatedIdTables.folds });
	const regions = innerRegions(config);
	const shownInside = entries.flatMap(({ id, parseId }) => (parseId !== undefined && regions.has(parseId) ? [decided.of(id, parseId)] : []));
	lines.push(`    inner: &[${kindIds(ascending([...regions.keys(), ...shownInside]))}],`);
	lines.push(`    named_extras: ${namedExtras(nodeMap)},`);
	lines.push(`};`);
	lines.push('');
	lines.push(`/// The grammar's root kinds: a render whose root is one of them is a document.`);
	lines.push(`pub const ROOT_KINDS: &[KindId] = &[${kindIds(rootKindIds(nodeMap))}];`);

	const { claimed, folded } = decided;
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
	for (const entry of entries) {
		const displayStr = treeNameOf(entry);
		lines.push(`        ${entry.id} => ${rustStringLiteral(displayStr)}, // ${rustStringLiteral(entry.kind)}`);
		if (entry.parseId !== undefined && entry.parseId !== entry.id && entry.parseName !== undefined) {
			lines.push(`        ${entry.parseId} => ${rustStringLiteral(entry.parseName)}, // ${rustStringLiteral(entry.kind)}`);
		}
	}
	lines.push(`        _ => "<unknown>",`);
	lines.push(`    }`);
	lines.push(`}`);

	lines.push('');

	return lines.join('\n');
}
