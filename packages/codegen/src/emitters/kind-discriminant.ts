import type { KindParserMetadata, NodeMap } from '../compiler/types.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import { literalType, printTypeExpression, qualifiedIdentifier } from './type-expression.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import type { GeneratedIdTables, GeneratedKindEntry } from '../dsl/symbol-table.ts';
import { findEntryForLiteralText, findOwnKindEntry } from '@semmetree/model/symbol-table';
import { kindIdText } from '../compiler/model/node-map.ts';
import { ERROR_KIND_ID, ERROR_KIND_NAME } from '@semmetree/model/error-kind';
import { findKindEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import type { KindRefInput } from './inputs/guards.ts';

export function collectCatalogKinds(generatedIdTables: GeneratedIdTables): readonly string[] {
	return [...toIdMap(generatedIdTables.kindIds).keys()];
}

export function kindRefOf(entry: KindEnumEntry): KindRefInput {
	return entry.nameless === true ? { id: entry.id } : { member: entry.member };
}

export function kindRefType(ref: KindRefInput): TypeExpression {
	return 'id' in ref ? literalType(ref.id) : qualifiedIdentifier('TSKindId', ref.member);
}

export function kindIdType(entry: KindEnumEntry): TypeExpression {
	return kindRefType(kindRefOf(entry));
}

export function kindIdRef(entry: KindEnumEntry): string {
	return printTypeExpression(kindIdType(entry));
}

export function kindEnumEntryOf(entry: GeneratedKindEntry, kindEntries: readonly KindEnumEntry[]): KindEnumEntry {
	const found = kindEntries.find((candidate) => candidate.id === entry.id && (candidate.kind === entry.kind || candidate.foldedKinds?.includes(entry.kind) === true));
	if (found === undefined) throw new Error(`TSKindId: the catalog row '${entry.kind}' (${entry.id}) has no member`);
	return found;
}

export function errorKindEntry(kindEntries: readonly KindEnumEntry[], where: string): KindEnumEntry {
	const entry = kindEntries.find((candidate) => candidate.id === ERROR_KIND_ID);
	if (entry === undefined) throw new Error(`${where}: the kind catalog has no ${ERROR_KIND_NAME} entry`);
	return entry;
}

export function findKindEntryForLiteral(
	kindEntries: readonly KindEnumEntry[],
	literalText: string
): KindEnumEntry | undefined {
	return findEntryForLiteralText(kindEntries, literalText);
}

export function hasKindId(kind: string, kindEntries: readonly KindEnumEntry[]): boolean {
	return findOwnKindEntry(kindEntries, kind) !== undefined;
}

export function fixedTextKinds(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): (readonly [kind: string, text: string])[] {
	return [...nodeMap.nodes].flatMap(([kind, node]) => {
		const text = node.foldedInto === undefined ? kindIdText(node) : undefined;
		return text !== undefined && hasKindId(kind, kindEntries) ? [[kind, text] as const] : [];
	});
}

export function kindDiscriminantEntry(kind: string, kindEntries: readonly KindEnumEntry[]): KindEnumEntry {
	const entry = findKindEntry(kindEntries, kind);
	if (!entry) {
		throw emitShapeFailure({
			code: 'kind-without-parser-symbol',
			ownerKind: kind,
			message:
				`kind '${kind}' has no parser symbol (TSGrammar-only). ` +
				`Tree-sitter inlined this rule during parser compilation; it can never carry a runtime $type. ` +
				`Either remove the codegen surface that references it, or add a synthetic parser-symbol entry to the catalog.`
		});
	}
	return entry;
}

export function kindDiscriminantType(kind: string, _nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression {
	return kindIdType(kindDiscriminantEntry(kind, kindEntries));
}

export function kindDiscriminantExpr(kind: string, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): string {
	return printTypeExpression(kindDiscriminantType(kind, nodeMap, kindEntries));
}

export function kindDiscriminantExprForId(id: number, kindEntries: readonly KindEnumEntry[]): string | undefined {
	const entry = kindEntries.find((e) => e.id === id);
	return entry === undefined ? undefined : kindIdRef(entry);
}

export function kindDiscriminantExprForLiteral(literalText: string, kindEntries: readonly KindEnumEntry[]): string {
	const entry = findKindEntryForLiteral(kindEntries, literalText);
	if (!entry) {
		throw emitShapeFailure({
			code: 'literal-without-parser-symbol',
			message: `literal '${literalText}' has no parser symbol (TSGrammar-only): tree-sitter inlined the rule that spells it, so it can never carry a runtime $type`,
			details: { text: literalText }
		});
	}
	return kindIdRef(entry);
}

function toIdMap(ids: GeneratedIdTables['kindIds']): Map<string, number> {
	const result = new Map<string, number>();
	for (const [name, row] of toCatalogMap(ids)) {
		if (row.id !== undefined) result.set(name, row.id);
	}
	return result;
}

interface CatalogRow {
	readonly id?: number;
	readonly parseId?: number;
	readonly parseName?: string;
	readonly parser?: KindParserMetadata;
}

function toCatalogMap(ids: GeneratedIdTables['kindIds']): Map<string, CatalogRow> {
	const entries = ids instanceof Map ? [...ids.entries()] : Object.entries(ids);
	const result = new Map<string, CatalogRow>();
	for (const [name, value] of entries) {
		if (typeof value === 'number') {
			result.set(name, { id: value });
		} else {
			result.set(name, value);
		}
	}
	return result;
}
