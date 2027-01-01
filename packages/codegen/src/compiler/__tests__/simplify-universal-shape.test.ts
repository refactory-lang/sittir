/**
 * Tests for Task 1.9 (PR0 rule-attributes refactor):
 * universal-shape canonicalization + post-condition check in simplify.ts.
 *
 * Per the spec's "Universal canonical shape" decision: every
 * AssembledBranch body (plain or link-minted), after simplification, should be a
 * SeqRule whose members are leaves (literals + slot-refs). No nested
 * structural rules with slot content.
 *
 * Task 1.9 adds:
 *   - canonicalizeSeqOfLeaves(rule): structural cleanup — flatten degenerate
 *     single-member seqs. Recurses through children. Does NOT push down
 *     attributes (enrich did that) or synthesize groups (decomposeOptional/
 *     Repeat did that).
 *   - assertUniversalShape(node): post-condition check that throws when the
 *     body is not a seq-of-leaves (or single leaf). Exposed for test use
 *     only — not yet wired into the production pipeline (deferred until PR1
 *     burn-in confirms the invariant holds across real grammars).
 */

import { withGeneratedIdTablesNode } from '../../__tests__/helpers/node-map-fixtures.ts';
import { CHOICE, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { canonicalizeSeqOfLeaves, assertUniversalShape } from '../simplify.ts';
import { AssembledBranch, AssembledPattern } from '../model/node-map.ts';
import type { RenderRule, SeqRule } from '@semmetree/model/rule';

// ---------------------------------------------------------------------------
// canonicalizeSeqOfLeaves
// ---------------------------------------------------------------------------

describe('canonicalizeSeqOfLeaves', () => {
	it('top-level seq of leaves stays unchanged', () => {
		const rule: SeqRule = {
			type: SEQ,
			members: [
				{ type: STRING, value: 'fn' },
				{ type: SYMBOL, name: 'name' },
				{ type: STRING, value: '(' },
				{ type: STRING, value: ')' }
			]
		};
		expect(canonicalizeSeqOfLeaves(rule)).toEqual(rule);
	});

	it('degenerate single-member seq gets flattened', () => {
		const inner: RenderRule = { type: SYMBOL, name: 'X' };
		const rule: SeqRule = { type: SEQ, members: [inner] };
		expect(canonicalizeSeqOfLeaves(rule)).toEqual(inner);
	});

	it('nested single-member seq gets recursively flattened', () => {
		// seq([seq([X])]) -> X
		const inner: RenderRule = { type: SYMBOL, name: 'X' };
		const rule: SeqRule = {
			type: SEQ,
			members: [{ type: SEQ, members: [inner] }]
		};
		expect(canonicalizeSeqOfLeaves(rule)).toEqual(inner);
	});

	it('is idempotent (running twice produces same result)', () => {
		const rule: SeqRule = {
			type: SEQ,
			members: [
				{ type: STRING, value: '{' },
				{ type: SEQ, members: [{ type: SYMBOL, name: 'body' }] },
				{ type: STRING, value: '}' }
			]
		};
		const once = canonicalizeSeqOfLeaves(rule);
		const twice = canonicalizeSeqOfLeaves(once);
		expect(twice).toEqual(once);
	});
});

// ---------------------------------------------------------------------------
// assertUniversalShape
// ---------------------------------------------------------------------------

describe('assertUniversalShape', () => {
	it('passes for well-shaped AssembledBranch (seq of leaves)', () => {
		const body: RenderRule = {
			type: SEQ,
			members: [
				{ type: STRING, value: 'fn' },
				{ type: SYMBOL, name: 'name' }
			]
		};
		const node = withGeneratedIdTablesNode((kindEntries) => new AssembledBranch('function_decl', body, body, { kindEntries }));
		expect(() => assertUniversalShape(node, { simplifiedRules: { [node.kind]: body } })).not.toThrow();
	});

	it('passes for well-shaped link-minted AssembledBranch (seq of leaves)', () => {
		const body: RenderRule = {
			type: SEQ,
			members: [
				{ type: SYMBOL, name: 'modifier' },
				{ type: STRING, value: 'static' }
			]
		};
		const node = withGeneratedIdTablesNode((kindEntries) => new AssembledBranch('_modifiers', { ...body, annotations: { hoisted: true } }, { ...body, annotations: { hoisted: true } }, { kindEntries }));
		expect(() => assertUniversalShape(node, { simplifiedRules: { [node.kind]: body } })).not.toThrow();
	});

	it('passes for single-leaf body (non-seq)', () => {
		// A branch body that is just a single leaf is valid — it would have
		// been flattened by canonicalizeSeqOfLeaves from seq([X]) -> X.
		const body: RenderRule = { type: SYMBOL, name: 'X' };
		const node = withGeneratedIdTablesNode((kindEntries) => new AssembledBranch('_passthrough', { ...body, annotations: { hoisted: true } }, { ...body, annotations: { hoisted: true } }, { kindEntries }));
		expect(() => assertUniversalShape(node, { simplifiedRules: { [node.kind]: body } })).not.toThrow();
	});

	it('throws with offending sub-rule type in error message', () => {
		const body: RenderRule = {
			type: SEQ,
			members: [
				{
					type: CHOICE,
					members: [
						{ type: SYMBOL, name: 'a' },
						{ type: SYMBOL, name: 'b' }
					]
				}
			]
		};
		const node = withGeneratedIdTablesNode((kindEntries) => new AssembledBranch('_choice_wrap', { ...body, annotations: { hoisted: true } }, { ...body, annotations: { hoisted: true } }, { kindEntries }));
		expect(() => assertUniversalShape(node, { simplifiedRules: { [node.kind]: body } })).toThrow(/CHOICE/);
	});

	it('throws for non-seq, non-leaf body (e.g. bare choice)', () => {
		const body: RenderRule = {
			type: CHOICE,
			members: [
				{ type: SYMBOL, name: 'a' },
				{ type: SYMBOL, name: 'b' }
			]
		};
		const node = withGeneratedIdTablesNode((kindEntries) => new AssembledBranch('_choice_kind', { ...body, annotations: { hoisted: true } }, { ...body, annotations: { hoisted: true } }, { kindEntries }));
		expect(() => assertUniversalShape(node, { simplifiedRules: { [node.kind]: body } })).toThrow(/Universal-shape violation/);
	});

	it('no-ops for non-branch / non-group nodes (e.g. pattern leaves)', () => {
		const leaf = withGeneratedIdTablesNode((kindEntries) => new AssembledPattern('identifier', {
			type: PATTERN,
			value: '[a-z]+'
		}, { kindEntries }));
		expect(() => assertUniversalShape(leaf, { simplifiedRules: {} })).not.toThrow();
	});
});
