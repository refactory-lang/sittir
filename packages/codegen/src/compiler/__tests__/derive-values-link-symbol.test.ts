/**
 * Tests for `deriveValuesForRule`'s handling of link-synthesized operator
 * symbols (Chunk D1 of the nonterminal-driven-slot-derivation design).
 *
 * `canonicalizeRuleLiterals` (link.ts) rewrites a field-wrapped operator
 * literal (`'<'`) into `symbol{ name: 'lt', literal: '<', metadata:
 * {symbolSource:'link'} }` — the `name` is the alias-target kind (the
 * runtime `$type`), and `literal` carries the original source string.
 * (debt PR-P1: the former top-level `SymbolRule.source` field is deleted;
 * `deriveValuesForRule` now keys on `literal !== undefined` alone — the
 * exact same condition, since `literal` was always co-written with
 * `source: 'link'` by this rule's one and only writer.)
 *
 * The OLD `symbol` case dropped `rule.literal` and emitted a `node-ref` to
 * `lt`/`eq_eq`/… — a PHANTOM kind ref in the operator enum (the type surface
 * showed `Lt | LtEq | EqEq | …`). Chunk D1 makes such a link-symbol emit a
 * TERMINAL value instead: `value = literal` (the source string the renderer
 * emits), `resolvedKind = name` (the kindId read-time matching keys on).
 */

import { makeAnnotations } from '../../dsl/annotations.ts';
import { CHOICE, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, it, expect } from 'vitest';
import { deriveValuesForRule, isTerminalValue, isNodeRef } from '../model/node-map.ts';
import type { Rule } from '@semmetree/model/rule';

describe('deriveValuesForRule — link-synthesized operator symbols (D1)', () => {
	it('a link-symbol carrying a literal emits a terminal of the SOURCE string', () => {
		const rule: Rule = { type: SYMBOL, name: 'lt', literal: '<' };
		const out = deriveValuesForRule(rule, { kindEntries: [] }, 'single');
		expect(out).toHaveLength(1);
		const v = out[0]!;
		expect(isTerminalValue(v)).toBe(true);
		if (isTerminalValue(v)) {
			// Renders the source string, not a phantom kind ref.
			expect(v.value).toBe('<');
			// Read-time matching keys on the alias-target kindId.
			expect(v.resolvedKind).toBe('lt');
			expect(v.multiplicity).toBe('single');
		}
	});

	it('a plain grammar symbol (no literal) still emits a node-ref', () => {
		const rule: Rule = { type: SYMBOL, name: 'primary_expression' };
		const out = deriveValuesForRule(rule, { kindEntries: [] }, 'single');
		expect(out).toHaveLength(1);
		expect(isNodeRef(out[0]!)).toBe(true);
	});

	it('a symbol WITHOUT a literal falls back to a node-ref, even carrying link metadata', () => {
		// (debt PR-P1) Proves deriveValuesForRule keys on the STRUCTURAL
		// `literal` field alone, not on the opaque `metadata` bag — a symbol
		// tagged `metadata.symbolSource: 'link'` but with no `literal` must
		// still fall back to a node-ref.
		const rule: Rule = { type: SYMBOL, name: 'lt', annotations: makeAnnotations({ symbolSource: 'link' }) };
		const out = deriveValuesForRule(rule, { kindEntries: [] }, 'single');
		expect(out).toHaveLength(1);
		expect(isNodeRef(out[0]!)).toBe(true);
	});

	it('a choice of link-operator-literals yields a union of source-string terminals (no phantom refs)', () => {
		const rule: Rule = {
			type: CHOICE,
			members: [
				{ type: SYMBOL, name: 'lt', literal: '<' },
				{ type: SYMBOL, name: 'lt_eq', literal: '<=' },
				{ type: SYMBOL, name: 'eq_eq', literal: '==' },
				{ type: STRING, value: 'not in' }
			]
		};
		const out = deriveValuesForRule(rule, { kindEntries: [] }, 'nonEmptyArray');
		const strings = out.filter(isTerminalValue).map((v) => v.value);
		expect(strings).toEqual(expect.arrayContaining(['<', '<=', '==', 'not in']));
		// No phantom kind refs leak into the union.
		expect(out.some(isNodeRef)).toBe(false);
	});
});

describe('deriveValuesForRule — literals inside a token', () => {
	const entries = [{ kind: 'dquote', id: 70, anon: true, symbolName: '"', literalText: '"' }];
	const choice = { type: CHOICE, fieldName: 'content', members: [{ type: STRING, value: 'n' }, { type: STRING, value: '"' }] } as unknown as Rule;

	it('stores every interior literal as text: the parser emits no node inside a token', () => {
		const rule = { type: SEQ, tokenized: true, members: [{ type: STRING, value: '\\' }, choice] } as unknown as Rule;
		const out = deriveValuesForRule(rule, { kindEntries: entries }, 'single');
		expect(out.map((v) => (isTerminalValue(v) ? [v.value, v.resolvedKind] : undefined))).toEqual([
			['\\', undefined],
			['n', undefined],
			['"', undefined]
		]);
	});

	it('resolves the same literal to its kind outside a token', () => {
		const out = deriveValuesForRule(choice, { kindEntries: entries }, 'single');
		expect(out.map((v) => (isTerminalValue(v) ? v.resolvedKind : undefined))).toEqual([undefined, 'dquote']);
	});
});

