import { kindIdTablesOf } from '../../__tests__/helpers/node-map-fixtures.ts';
import { admittedLineEndings } from '../model/line-endings.ts';
import {
	CHOICE,
	FIELD,
	OPTIONAL,
	PATTERN,
	REPEAT,
	REPEAT1,
	SEQ,
	STRING,
	SYMBOL,
} from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, it, expect } from 'vitest';
import {
	normalizeGrammar,
	factorSeqChoice,
	rulesEqual,
	tokenToName,
	collapseWrappers,
	fanOutSeqChoices,
	factorChoiceBranches
} from '../normalize.ts';
import { classifyNode } from '../assemble.ts';
import type { Rule } from '@semmetree/model/rule';
import type { LinkedGrammar, ExternalRole } from '../types.ts';

function makeLinked(rules: Record<string, Rule<'link'>>, overrides?: Partial<LinkedGrammar>): LinkedGrammar {
	return {
		name: 'test',
		fileTypes: [],
		rules: Object.fromEntries(
			Object.entries(rules).map(([name, rule]) => [
				name,
				rule.hidden === undefined ? { ...rule, hidden: name.startsWith('_') } : rule
			])
		),
		supertypes: new Set(),
		factoryInline: new Set(),
		externalRoles: new Map<string, ExternalRole>(),
		word: null,
		references: [],
		splicedNames: new Set(),
		cycleSeats: new Map(),
		generatedIdTables: kindIdTablesOf([]),
		lineEndings: admittedLineEndings({ name: 'test', rules }, null),
		...overrides
	};
}

describe('Normalize — rulesEqual', () => {
	it('compares string rules', () => {
		expect(rulesEqual({ type: STRING, value: 'a' }, { type: STRING, value: 'a' })).toBe(true);
		expect(rulesEqual({ type: STRING, value: 'a' }, { type: STRING, value: 'b' })).toBe(false);
	});

	it('compares seq rules recursively', () => {
		const a: Rule = { type: SEQ, members: [{ type: STRING, value: 'x' }] };
		const b: Rule = { type: SEQ, members: [{ type: STRING, value: 'x' }] };
		const c: Rule = { type: SEQ, members: [{ type: STRING, value: 'y' }] };
		expect(rulesEqual(a, b)).toBe(true);
		expect(rulesEqual(a, c)).toBe(false);
	});

	it('different types are not equal', () => {
		expect(rulesEqual({ type: STRING, value: 'a' }, { type: PATTERN, value: 'a' })).toBe(false);
	});
});

describe('Normalize — factorSeqChoice', () => {
	it('extracts common prefix from seq branches', () => {
		const branches: Rule[] = [
			{
				type: SEQ,
				members: [
					{ type: STRING, value: 'fn' },
					{ type: STRING, value: 'a' }
				]
			},
			{
				type: SEQ,
				members: [
					{ type: STRING, value: 'fn' },
					{ type: STRING, value: 'b' }
				]
			}
		];
		const result = factorSeqChoice(branches);
		// After factoring, common prefix 'fn' is extracted
		expect(result).toBeDefined();
	});

	it('returns branches unchanged when no common prefix', () => {
		const branches: Rule[] = [
			{ type: SEQ, members: [{ type: STRING, value: 'a' }] },
			{ type: SEQ, members: [{ type: STRING, value: 'b' }] }
		];
		const result = factorSeqChoice(branches);
		expect(result).toHaveLength(2);
	});
});

describe('Normalize — tokenToName', () => {
	it('maps punctuation to readable names', () => {
		expect(tokenToName(';')).toBe('semi');
		expect(tokenToName('{')).toBe('brace');
		expect(tokenToName('(')).toBe('paren');
		expect(tokenToName('[')).toBe('bracket');
		expect(tokenToName(',')).toBe('comma');
		expect(tokenToName(':')).toBe('colon');
	});

	it('passes through alphanumeric tokens', () => {
		expect(tokenToName('pub')).toBe('pub');
		expect(tokenToName('fn')).toBe('fn');
	});
});

describe('Normalize — normalizeGrammar()', () => {
	it('produces a SimplifiedGrammar preserving named content', () => {
		const linked = makeLinked({
			item: {
				type: SEQ,
				members: [
					{ type: STRING, value: 'fn' },
					{
						type: FIELD,
						name: 'body',
						content: { type: SYMBOL, name: 'block' }
					}
				]
			},
			block: { type: STRING, value: '{}' }
		});
		const normalized = normalizeGrammar(linked);
		expect(normalized.name).toBe('test');
		expect(normalized.normalizedRules['item']).toBeDefined();
		// Field metadata must be preserved
		const item = normalized.normalizedRules['item'] as any;
		const fieldMember =
			item.members?.find((m: any) => m.fieldName === 'body') ?? (item.fieldName === 'body' ? item : null);
		expect(fieldMember).toBeTruthy();
	});

	// Note: the test that asserted "normalize wraps visible choice members
	// in variants" moved to link.test.ts after variant tagging was
	// relocated to Link in commit (Phase 2 classification cleanup).
	// See `link.test.ts → 'tagVariants wraps visible choice members'`.

	it('folds a hidden repeat-helper reference into its sole referrer', () => {
		// `parent`'s ENTIRE body is a reference to `_x_repeat1`, a hidden kind
		// whose own body is `repeat1(...)`. The reference is single-use (not
		// kept), so normalize's inline-hoist fixpoint should splice
		// `_x_repeat1`'s (wrapper-deleted) body into `parent` — the same
		// treatment a hidden GROUP reference already gets. Before the fix,
		// `resolveGroupOrMultiInlineTarget` only recognized a REPEAT/REPEAT1
		// wrapper NODE, which is already gone by the time this fixpoint runs
		// (it operates on the wrapper-deleted view) — so `_x_repeat1` never
		// folded and `parent` stayed a bare, unfolded SYMBOL reference.
		const linked = makeLinked({
			parent: { type: SYMBOL, name: '_x_repeat1', inline: true },
			_x_repeat1: { type: REPEAT1, content: { type: PATTERN, value: 'x' } }
		});
		const normalized = normalizeGrammar(linked);
		const parentRule = normalized.normalizedRules['parent']!;
		expect(parentRule.type).not.toBe('SYMBOL');
		// The unfolded shape misclassified as 'branch' (a bare SYMBOL ref);
		// once folded, `parent`'s all-text repeated body classifies as 'pattern'.
		expect(classifyNode('parent', parentRule, { kindEntries: [] })).toBe('pattern');
	});
});

// ---------------------------------------------------------------------------
// T060 — fanOutSeqChoices
// ---------------------------------------------------------------------------

describe('Normalize — fanOutSeqChoices (T060)', () => {
	it('distributes a seq over an inner choice', () => {
		const rule: Rule = {
			type: SEQ,
			members: [
				{ type: STRING, value: 'a' },
				{
					type: CHOICE,
					members: [
						{ type: STRING, value: 'b' },
						{ type: STRING, value: 'c' }
					]
				},
				{ type: STRING, value: 'd' }
			]
		};
		const out = fanOutSeqChoices(rule);
		expect(out.type).toBe('CHOICE');
		const branches = (out as any).members;
		expect(branches).toHaveLength(2);
		expect(branches[0].type).toBe('SEQ');
		expect(branches[0].members.map((m: any) => m.value)).toEqual(['a', 'b', 'd']);
		expect(branches[1].members.map((m: any) => m.value)).toEqual(['a', 'c', 'd']);
	});

	it('keeps the choice\'s ids on the distributed choice and the seq\'s on each branch, and factoring back restores both', () => {
		const rule = {
			type: SEQ,
			id: 'rule:k:root',
			absorbedIds: ['rule:k:members.0'],
			members: [
				{ type: STRING, value: 'a', id: 'rule:k:members.1' },
				{
					type: CHOICE,
					id: 'rule:k:members.2',
					absorbedIds: ['rule:k:members.2/members.0'],
					members: [
						{ type: STRING, value: 'b', id: 'rule:k:members.2/members.1' },
						{ type: STRING, value: 'c', id: 'rule:k:members.2/members.2' }
					]
				}
			]
		} as Rule;
		const out = fanOutSeqChoices(rule) as any;
		expect(out.type).toBe('CHOICE');
		expect(out.id).toBe('rule:k:members.2');
		expect(out.absorbedIds).toEqual(['rule:k:members.2/members.0']);
		for (const branch of out.members) expect([branch.type, branch.id, branch.absorbedIds]).toEqual(['SEQ', 'rule:k:root', ['rule:k:members.0']]);
		const back = factorChoiceBranches(out) as any;
		expect([back.type, back.id, back.absorbedIds]).toEqual(['SEQ', 'rule:k:root', ['rule:k:members.0']]);
		const inner = back.members[1];
		expect([inner.type, inner.id, inner.absorbedIds]).toEqual(['CHOICE', 'rule:k:members.2', ['rule:k:members.2/members.0']]);
		expect(inner.members.map((m: { id: string; absorbedIds?: string[] }) => [m.id, m.absorbedIds])).toEqual([
			['rule:k:members.2/members.1', undefined],
			['rule:k:members.2/members.2', undefined]
		]);
	});

	it('gives a factored choice one identity: the inner choice keeps the source choice\'s id, the seq takes its arms\'', () => {
		const rule = {
			type: CHOICE,
			id: 'rule:k:root',
			members: [
				{ type: SEQ, id: 'rule:k:members.0', members: [{ type: STRING, value: 'a', id: 'rule:k:members.0/members.0' }, { type: STRING, value: 'x', id: 'rule:k:members.0/members.1' }] },
				{ type: SEQ, id: 'rule:k:members.1', members: [{ type: STRING, value: 'a', id: 'rule:k:members.1/members.0' }, { type: STRING, value: 'y', id: 'rule:k:members.1/members.1' }] }
			]
		} as Rule;
		const out = factorChoiceBranches(rule) as any;
		expect(out.type).toBe('SEQ');
		expect(out.id).toBeUndefined();
		expect([...out.absorbedIds].sort()).toEqual(['rule:k:members.0', 'rule:k:members.1']);
		const inner = out.members[1];
		expect([inner.type, inner.id]).toEqual(['CHOICE', 'rule:k:root']);
		expect(inner.members.map((m: { id: string; absorbedIds?: string[] }) => [m.id, m.absorbedIds])).toEqual([
			['rule:k:members.0/members.1', undefined],
			['rule:k:members.1/members.1', undefined]
		]);
	});

	it('leaves multi-choice seqs alone', () => {
		// Two choices in one seq → combinatorial explosion. Skip.
		const rule: Rule = {
			type: SEQ,
			members: [
				{
					type: CHOICE,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'b' }
					]
				},
				{
					type: CHOICE,
					members: [
						{ type: STRING, value: 'x' },
						{ type: STRING, value: 'y' }
					]
				}
			]
		};
		const out = fanOutSeqChoices(rule);
		expect(out.type).toBe('SEQ');
	});
});

// ---------------------------------------------------------------------------
// T061 — factorChoiceBranches
// ---------------------------------------------------------------------------

describe('Normalize — factorChoiceBranches (T061)', () => {
	it('extracts a common prefix across seq branches', () => {
		const rule: Rule = {
			type: CHOICE,
			members: [
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'x' }
					]
				},
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'y' }
					]
				},
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'z' }
					]
				}
			]
		};
		const out = factorChoiceBranches(rule) as any;
		expect(out.type).toBe('SEQ');
		expect(out.members[0]).toEqual({ type: 'STRING', value: 'a' });
		expect(out.members[1].type).toBe('CHOICE');
		expect(out.members[1].members.map((m: any) => m.value)).toEqual(['x', 'y', 'z']);
	});

	it('extracts a common suffix across seq branches', () => {
		const rule: Rule = {
			type: CHOICE,
			members: [
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'x' },
						{ type: STRING, value: ';' }
					]
				},
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'y' },
						{ type: STRING, value: ';' }
					]
				}
			]
		};
		const out = factorChoiceBranches(rule) as any;
		expect(out.type).toBe('SEQ');
		expect(out.members[0].type).toBe('CHOICE');
		expect(out.members[1]).toEqual({ type: 'STRING', value: ';' });
	});

	it('factors bare atom against seq(atom, tail) into seq(atom, optional(tail))', () => {
		// choice('a', seq('a', 'b')) — shared 'a' prefix, one branch has a
		// trailing 'b', the other is bare. Canonical form: seq('a', optional('b')).
		// Matches the grammar pattern `choice(seq(KW, body), KW)` used to
		// express "KW and optional body" with explicit precedence control.
		const rule: Rule = {
			type: CHOICE,
			members: [
				{ type: STRING, value: 'a' },
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'b' }
					]
				}
			]
		};
		const out = factorChoiceBranches(rule) as any;
		expect(out.type).toBe('SEQ');
		expect(out.members).toHaveLength(2);
		expect(out.members[0]).toEqual({ type: 'STRING', value: 'a' });
		expect(out.members[1].type).toBe('OPTIONAL');
		expect(out.members[1].content).toEqual({ type: 'STRING', value: 'b' });
	});

	it('leaves choice-of-unrelated-atoms alone', () => {
		// No common prefix/suffix → choice is preserved. Covers the
		// common grammar pattern `choice(identifier, _reserved_identifier)`
		// where the branches are alternative references, not prefixable seqs.
		const rule: Rule = {
			type: CHOICE,
			members: [
				{ type: SYMBOL, name: 'identifier' },
				{ type: SYMBOL, name: '_reserved_identifier' }
			]
		};
		const out = factorChoiceBranches(rule);
		expect(out.type).toBe('CHOICE');
	});

	it('wraps the differing middle in optional when one branch omits it', () => {
		// choice(seq(a,b,c), seq(a,c)) — common prefix 'a', common suffix 'c',
		// middle differs (one branch has 'b', the other is empty). The empty
		// branch represents "this slot is optional", so the factored result
		// should be `seq(a, optional(b), c)` — NOT a choice that drops the
		// empty branch and emits `seq(a, b, c)`.
		const rule: Rule = {
			type: CHOICE,
			members: [
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'b' },
						{ type: STRING, value: 'c' }
					]
				},
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'c' }
					]
				}
			]
		};
		const out = factorChoiceBranches(rule) as any;
		expect(out.type).toBe('SEQ');
		expect(out.members).toHaveLength(3);
		expect(out.members[0]).toEqual({ type: 'STRING', value: 'a' });
		expect(out.members[1].type).toBe('OPTIONAL');
		expect(out.members[1].content).toEqual({ type: 'STRING', value: 'b' });
		expect(out.members[2]).toEqual({ type: 'STRING', value: 'c' });
	});

	it('wraps a choice in optional when one branch is empty and others differ', () => {
		// choice(seq(a,b,c), seq(a,d,c), seq(a,c)) — prefix 'a', suffix 'c',
		// middle is choice(b,d) plus an empty body. Expected:
		// seq(a, optional(choice(b, d)), c)
		const rule: Rule = {
			type: CHOICE,
			members: [
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'b' },
						{ type: STRING, value: 'c' }
					]
				},
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'd' },
						{ type: STRING, value: 'c' }
					]
				},
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'c' }
					]
				}
			]
		};
		const out = factorChoiceBranches(rule) as any;
		expect(out.type).toBe('SEQ');
		expect(out.members[1].type).toBe('OPTIONAL');
		expect(out.members[1].content.type).toBe('CHOICE');
		expect(out.members[1].content.members.map((m: any) => m.value)).toEqual(['b', 'd']);
	});
});

// ---------------------------------------------------------------------------
// T062 — collapseWrappers (already wired into normalizeGrammar())
// ---------------------------------------------------------------------------

describe('Normalize — collapseWrappers (T062)', () => {
	it('collapses optional(optional(x)) → optional(x)', () => {
		const rule: Rule<'link'> = {
			type: OPTIONAL,
			content: { type: OPTIONAL, content: { type: STRING, value: 'a' } }
		};
		const out = collapseWrappers(rule) as any;
		expect(out.type).toBe('OPTIONAL');
		expect(out.content.type).toBe('STRING');
	});

	it('collapses repeat(repeat(x)) → repeat(x)', () => {
		const rule: Rule<'link'> = {
			type: REPEAT,
			content: { type: REPEAT, content: { type: STRING, value: 'a' } }
		};
		const out = collapseWrappers(rule) as any;
		expect(out.type).toBe('REPEAT');
		expect(out.content.type).toBe('STRING');
	});

	it('collapses optional(repeat(x)) → repeat(x)', () => {
		const rule: Rule<'link'> = {
			type: OPTIONAL,
			content: { type: REPEAT, content: { type: STRING, value: 'a' } }
		};
		const out = collapseWrappers(rule) as any;
		expect(out.type).toBe('REPEAT');
	});

	it('collapses single-member seq/choice', () => {
		const seq: Rule = {
			type: SEQ,
			members: [{ type: STRING, value: 'a' }]
		};
		const choice: Rule = {
			type: CHOICE,
			members: [{ type: STRING, value: 'a' }]
		};
		expect(collapseWrappers(seq).type).toBe('STRING');
		expect(collapseWrappers(choice).type).toBe('STRING');
	});
});

describe("factorChoiceBranches loses none of its arms' stamped attributes", () => {
	const sym = (name: string, id: string): Rule<'link'> => ({ type: SYMBOL, name, id }) as Rule<'link'>;
	const seq = (id: string, attrs: Record<string, unknown>, ...members: Rule<'link'>[]): Rule<'link'> =>
		({ type: SEQ, id, ...attrs, members }) as Rule<'link'>;
	const choice = (...members: Rule<'link'>[]): Rule<'link'> => ({ type: CHOICE, id: 'C', members }) as Rule<'link'>;

	it('a field every arm shares stays on the factored seq', () => {
		const out = factorChoiceBranches(choice(seq('A', { fieldName: 'f' }, sym('a', 'a0'), sym('x', 'x')), seq('B', { fieldName: 'f' }, sym('a', 'a1'), sym('y', 'y')))) as any;
		expect(out.type).toBe(SEQ);
		expect(out.fieldName).toBe('f');
		expect(out.members[1].type).toBe(CHOICE);
	});

	it('arms that disagree on a field do not factor', () => {
		const out = factorChoiceBranches(choice(seq('A', { fieldName: 'f' }, sym('a', 'a0'), sym('x', 'x')), seq('B', { fieldName: 'g' }, sym('a', 'a1'), sym('y', 'y')))) as any;
		expect(out.type).toBe(CHOICE);
		expect(out.members.map((arm: any) => arm.fieldName)).toEqual(['f', 'g']);
	});

	it('a seq arm with a field does not factor against a bare atom arm', () => {
		const out = factorChoiceBranches(choice(seq('A', { fieldName: 'f' }, sym('a', 'a0'), sym('x', 'x')), sym('a', 'a1'))) as any;
		expect(out.type).toBe(CHOICE);
		expect(out.members[0].fieldName).toBe('f');
	});

	it('identical arms keep the field they share when nothing is left to choose between', () => {
		const out = factorChoiceBranches(choice(seq('A', { fieldName: 'f' }, sym('a', 'a0'), sym('b', 'b0')), seq('B', { fieldName: 'f' }, sym('a', 'a1'), sym('b', 'b1')))) as any;
		expect(out.type).toBe(SEQ);
		expect(out.fieldName).toBe('f');
	});

	it('identical one-member arms keep the field they share on a seq around the member', () => {
		const out = factorChoiceBranches(choice(seq('A', { fieldName: 'f' }, sym('a', 'a0')), seq('B', { fieldName: 'f' }, sym('a', 'a1')))) as any;
		expect(out.type).toBe(SEQ);
		expect(out.fieldName).toBe('f');
		expect(out.members).toHaveLength(1);
	});
});

describe('factorChoiceBranches loses no fact of its arms', () => {
	const sym = (name: string, id: string, facts: Record<string, unknown> = {}): Rule<'link'> => ({ type: SYMBOL, name, id, ...facts }) as Rule<'link'>;
	const seq = (id: string, facts: Record<string, unknown>, ...members: Rule<'link'>[]): Rule<'link'> =>
		({ type: SEQ, id, ...facts, members }) as Rule<'link'>;
	const choice = (facts: Record<string, unknown>, ...members: Rule<'link'>[]): Rule<'link'> => ({ type: CHOICE, id: 'C', ...facts, members }) as Rule<'link'>;

	it('a fact every arm shares stays on the factored seq', () => {
		const shared = { annotations: { variantOf: 'k' } };
		const out = factorChoiceBranches(choice({}, seq('A', shared, sym('a', 'a0'), sym('x', 'x')), seq('B', shared, sym('a', 'a1'), sym('y', 'y')))) as any;
		expect(out.type).toBe(SEQ);
		expect(out.annotations).toEqual({ variantOf: 'k' });
	});

	it('arms that differ on a fact do not factor', () => {
		const out = factorChoiceBranches(choice({}, seq('A', { inlinedFrom: '_a' }, sym('a', 'a0'), sym('x', 'x')), seq('B', { inlinedFrom: '_b' }, sym('a', 'a1'), sym('y', 'y')))) as any;
		expect(out.type).toBe(CHOICE);
		expect(out.members.map((arm: any) => arm.inlinedFrom)).toEqual(['_a', '_b']);
	});

	it('arms that each repeat do not factor', () => {
		for (const multiplicity of ['array', 'nonEmptyArray']) {
			const out = factorChoiceBranches(choice({}, seq('A', { multiplicity }, sym('a', 'a0'), sym('x', 'x')), seq('B', { multiplicity }, sym('a', 'a1'), sym('y', 'y')))) as any;
			expect(out.type).toBe(CHOICE);
		}
	});

	it('a seq arm and an atom arm holding the same fact factor, and one holding another fact does not', () => {
		const label = { annotations: { variantOf: 'k' } };
		const same = factorChoiceBranches(choice({}, seq('A', label, sym('a', 'a0'), sym('x', 'x')), sym('a', 'a1', label))) as any;
		expect(same.type).toBe(SEQ);
		expect(same.annotations).toEqual({ variantOf: 'k' });
		const other = factorChoiceBranches(choice({}, seq('A', label, sym('a', 'a0'), sym('x', 'x')), sym('a', 'a1', { annotations: { variantOf: 'j' } }))) as any;
		expect(other.type).toBe(CHOICE);
	});

	it("the choice's own facts stay on the optional when one arm body is left", () => {
		const out = factorChoiceBranches(choice({ inlinedFrom: '_choice', metadata: { fieldSource: 'choice' } }, seq('A', {}, sym('a', 'a0'), sym('x', 'x')), seq('B', {}, sym('a', 'a1')))) as any;
		expect(out.type).toBe(SEQ);
		const inner = out.members[1];
		expect(inner.type).toBe(OPTIONAL);
		expect(inner.id).toBe('C');
		expect(inner.inlinedFrom).toBe('_choice');
		expect(inner.metadata).toEqual({ fieldSource: 'choice' });
	});

	it("the choice's own facts stay on the inner choice, and the arms' on the seq", () => {
		const out = factorChoiceBranches(choice({ inlinedFrom: '_choice' }, seq('A', { inlinedFrom: '_arm' }, sym('a', 'a0'), sym('x', 'x')), seq('B', { inlinedFrom: '_arm' }, sym('a', 'a1'), sym('y', 'y')))) as any;
		expect(out.type).toBe(SEQ);
		expect(out.inlinedFrom).toBe('_arm');
		expect(out.members[1].type).toBe(CHOICE);
		expect(out.members[1].inlinedFrom).toBe('_choice');
	});
});

describe("a kind root's facts stay on the root when normalize factors its choice", () => {
	const sym = (name: string, id: string): Rule<'link'> => ({ type: SYMBOL, name, id }) as Rule<'link'>;
	const seq = (id: string, ...members: Rule<'link'>[]): Rule<'link'> => ({ type: SEQ, id, members }) as Rule<'link'>;
	const leaf = (value: string): Rule<'link'> => ({ type: STRING, value }) as Rule<'link'>;
	const factoredRoot = (...arms: Rule<'link'>[]): any => {
		const k = { type: CHOICE, id: 'C', inlinedFrom: '_root', annotations: { hoisted: true }, members: arms } as Rule<'link'>;
		return normalizeGrammar(makeLinked({ k, a: leaf('a'), x: leaf('x'), y: leaf('y') })).normalizedRules['k'];
	};

	it('with several bodies left, the inner choice does not repeat them', () => {
		const out = factoredRoot(seq('A', sym('a', 'a0'), sym('x', 'x0')), seq('B', sym('a', 'a1'), sym('y', 'y0')));
		expect(out.type).toBe(SEQ);
		expect(out.inlinedFrom).toBeUndefined();
		expect(out.annotations).toEqual({ hoisted: true });
		const inner = out.members[1];
		expect(inner.type).toBe(CHOICE);
		expect(inner.inlinedFrom).toBe('_root');
		expect(inner.annotations).toBeUndefined();
	});

	it('with one body left, the optional holds inlinedFrom and the root keeps the rest', () => {
		const out = factoredRoot(seq('A', sym('a', 'a0'), sym('x', 'x0')), seq('B', sym('a', 'a1')));
		expect(out.type).toBe(SEQ);
		expect(out.inlinedFrom).toBeUndefined();
		expect(out.annotations).toEqual({ hoisted: true });
		const inner = out.members[1];
		expect(inner.inlinedFrom).toBe('_root');
		expect(inner.annotations).toBeUndefined();
	});

	it('with neither a choice nor an optional left, the root keeps inlinedFrom', () => {
		const out = factoredRoot(seq('A', sym('a', 'a0'), sym('x', 'x0')), seq('B', sym('a', 'a1'), sym('x', 'x1')));
		expect(out.type).toBe(SEQ);
		expect(out.members.map((member: Rule<'link'>) => member.type)).toEqual([SYMBOL, SYMBOL]);
		expect(out.inlinedFrom).toBe('_root');
		expect(out.annotations).toEqual({ hoisted: true });
	});
});
