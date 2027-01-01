import { withGeneratedIdTablesNode } from '../../__tests__/helpers/node-map-fixtures.ts';
import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { PATTERN, STRING } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, it, expect } from 'vitest';

import type { NodeMap } from '../../compiler/types.ts';
import type { AssembledNonterminal, NodeOrTerminal } from '../../compiler/model/node-map.ts';
import { AssembledKeyword, AssembledPattern, AssembledEnum } from '../../compiler/model/node-map.ts';
import {
	keywordPresenceKind,
	keywordPresenceValue,
} from '../../compiler/model/field-storage.ts';

// ---------------------------------------------------------------------------
// Test helpers (mirrors resolve-effective-literal.test.ts)
// ---------------------------------------------------------------------------

function makeNodeMap(nodes: [string, any][]): NodeMap {
	return {
		name: 'test',
		root: null,
		displayUnions: new Map(),
		fixedNameLiterals: {},
		reparseHosts: null,
		fileTypes: [],
		irSurface: undefined!,
		layout: new Set(),
		spelledTrivia: null,
		reservedWordsets: {},
		relaxedKeywords: {},
		polymorphVariants: {},
		fieldAliasMap: {},
		nodes: new Map(nodes),
		nodeByRuleId: new Map(),
		nodeByKindId: new Map(),
		normalizedRules: {},
		slotByRuleId: new Map(),
		signatures: { signatures: new Map() },
	};
}

function makeField(values: readonly NodeOrTerminal[]): AssembledNonterminal {
	return {
		name: 'field',
		propertyName: 'field',
		paramName: 'field',
		values,
		hasTrailingDelimiter: false,
		hasLeadingDelimiter: false
	} as AssembledNonterminal;
}

const terminal = (value: string, multiplicity: NodeOrTerminal['multiplicity']): NodeOrTerminal => ({
	value,
	multiplicity
});
const ref = (name: string, multiplicity: NodeOrTerminal['multiplicity']): NodeOrTerminal => ({
	node: { kind: 'unresolved-ref', name },
	multiplicity
});

function makeKeyword(kind: string, text: string, kindEntries: readonly GeneratedKindEntry[]): AssembledKeyword {
	return new AssembledKeyword(kind, { type: STRING, value: text }, { kindEntries });
}

function makeEnum(kind: string, values: string[], kindEntries: readonly GeneratedKindEntry[]): AssembledEnum {
	return new AssembledEnum(kind, {
		type: 'enum',
		members: values.map((v) => ({ type: 'STRING', value: v }))
	} as any, { kindEntries });
}

function makeLeaf(kind: string, kindEntries: readonly GeneratedKindEntry[]): AssembledPattern {
	return new AssembledPattern(kind, { type: PATTERN, value: '' }, { kindEntries });
}

// ---------------------------------------------------------------------------
// keywordPresenceKind — shape matrix
// ---------------------------------------------------------------------------

describe('keywordPresenceKind', () => {
	describe('boolean classification', () => {
		it("optional(STRING('mut')) → 'boolean'", () => {
			const f = makeField([terminal('mut', 'optional')]);
			expect(keywordPresenceKind(f, makeNodeMap([]))).toBe('boolean');
		});

		it('optional(SYMBOL(_kw_mut)) where _kw_mut = "mut" → boolean', () => {
			const f = makeField([ref('_kw_mut', 'optional')]);
			const nm = makeNodeMap([['_kw_mut', withGeneratedIdTablesNode((kindEntries) => makeKeyword('_kw_mut', 'mut', kindEntries))]]);
			expect(keywordPresenceKind(f, nm)).toBe('boolean');
		});

	});

	describe('count classification', () => {
		it("repeat1(STRING('.')) → 'count'", () => {
			const f = makeField([terminal('.', 'nonEmptyArray')]);
			expect(keywordPresenceKind(f, makeNodeMap([]))).toBe('count');
		});

		it("repeat(STRING(',')) → 'count'", () => {
			const f = makeField([terminal(',', 'array')]);
			expect(keywordPresenceKind(f, makeNodeMap([]))).toBe('count');
		});

		it("repeat(_kw_async) where _kw_async = 'async' → 'count'", () => {
			const f = makeField([ref('_kw_async', 'array')]);
			const nm = makeNodeMap([['_kw_async', withGeneratedIdTablesNode((kindEntries) => makeKeyword('_kw_async', 'async', kindEntries))]]);
			expect(keywordPresenceKind(f, nm)).toBe('count');
		});
	});

	describe('null classification', () => {
		it("optional(enum-of-2('pub','priv')) → null (literal-union, not keyword-presence)", () => {
			// Single optional entry pointing at an enum with 2+ values —
			// resolveEntryLiteral returns undefined because enum isn't
			// single-value. So the single-entry-optional branch doesn't fire.
			const f = makeField([ref('enum_vis', 'optional')]);
			const nm = makeNodeMap([['enum_vis', withGeneratedIdTablesNode((kindEntries) => makeEnum('enum_vis', ['pub', 'priv'], kindEntries))]]);
			expect(keywordPresenceKind(f, nm)).toBeNull();
		});

		it('repeat(choice(STRING, SYMBOL($.kind))) → null (non-literal symbol disqualifies)', () => {
			const f = makeField([terminal('const', 'array'), ref('mutable_specifier', 'array')]);
			const nm = makeNodeMap([['mutable_specifier', withGeneratedIdTablesNode((kindEntries) => makeLeaf('mutable_specifier', kindEntries))]]);
			expect(keywordPresenceKind(f, nm)).toBeNull();
		});

		it('optional($.kind) → null (non-literal symbol)', () => {
			const f = makeField([ref('identifier', 'optional')]);
			const nm = makeNodeMap([['identifier', withGeneratedIdTablesNode((kindEntries) => makeLeaf('identifier', kindEntries))]]);
			expect(keywordPresenceKind(f, nm)).toBeNull();
		});

		it('single required literal → null (not optional, not repeat)', () => {
			const f = makeField([terminal('break', 'single')]);
			expect(keywordPresenceKind(f, makeNodeMap([]))).toBeNull();
		});

		it('several repeated literals → null (a list of kind ids, which keeps their order)', () => {
			const f = makeField([terminal('a', 'nonEmptyArray'), terminal('b', 'nonEmptyArray')]);
			expect(keywordPresenceKind(f, makeNodeMap([]))).toBeNull();
		});

		it('empty values → null', () => {
			const f = makeField([]);
			expect(keywordPresenceKind(f, makeNodeMap([]))).toBeNull();
		});
	});
});

// ---------------------------------------------------------------------------
// keywordPresenceValue
// ---------------------------------------------------------------------------

describe('keywordPresenceValue', () => {
	it("returns the literal for optional(STRING('mut'))", () => {
		const f = makeField([terminal('mut', 'optional')]);
		expect(keywordPresenceValue(f, makeNodeMap([]))).toBe('mut');
	});

	it('returns the keyword text for optional(SYMBOL(_kw_async))', () => {
		const f = makeField([ref('_kw_async', 'optional')]);
		const nm = makeNodeMap([['_kw_async', withGeneratedIdTablesNode((kindEntries) => makeKeyword('_kw_async', 'async', kindEntries))]]);
		expect(keywordPresenceValue(f, nm)).toBe('async');
	});

	it('returns the counted keyword for repeat1(STRING(\'.\'))', () => {
		const f = makeField([terminal('.', 'nonEmptyArray')]);
		expect(keywordPresenceValue(f, makeNodeMap([]))).toBe('.');
	});

	it('returns undefined for a list of several keywords', () => {
		const f = makeField([terminal('a', 'array'), terminal('b', 'array')]);
		expect(keywordPresenceValue(f, makeNodeMap([]))).toBeUndefined();
	});
});
