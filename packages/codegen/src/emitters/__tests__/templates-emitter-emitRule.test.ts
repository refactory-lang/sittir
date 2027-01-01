/**
 * Per-case tests for the new template emitter's `emitRule` dispatcher
 * (Task 2.3 of PR1 — rule-attributes-and-template-emitter refactor).
 *
 * Each Rule.type case has its own focused tests that exercise the
 * minimum machinery required: a Rule subtree + a minimal `EmitCtx`.
 * The slot back-pointer (`ctx.nodeMap.slotByRuleId`) is populated by
 * hand only for cases where a slot lookup is required — symbol /
 * field emissions. Other cases keep an empty map.
 */

import { makeAnnotations } from '../../dsl/annotations.ts';
import { CHOICE, DEDENT, INDENT, NEWLINE, PATTERN, SEQ, STRING, SUPERTYPE, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import type {
	ChoiceRule,
	DedentRule,
	EnumRule,
	IndentRule,
	NewlineRule,
	PatternRule,
	Rule,
	SeqRule,
	StringRule,
	SymbolRule
} from '@semmetree/model/rule';
import { AbstractAssembledCompound, type AssembledNonterminal, type NodeOrTerminal } from '../../compiler/model/node-map.ts';
import { emitRule, type EmitCtx } from '../templates.ts';
import { NO_JOINS } from '@semmetree/model/join-seams';
import { showBody } from './support/show-body.ts';
import type { RenderRule } from '@semmetree/model/rule';
import type { Body } from '@semmetree/model/render-body';

const shown = (rule: RenderRule, ctx: EmitCtx): string => showBody(emitRule(rule, ctx));
const ownedBy = (slots: Record<string, AssembledNonterminal>) =>
	({
		slotByRuleId: new Map([['test', new Map(Object.entries(slots))]]),
		nodeByRuleId: new Map(),
		nodes: new Map([['test', Object.defineProperties(Object.create(AbstractAssembledCompound.prototype) as object, { kind: { value: 'test' }, slots: { value: Object.values(slots) } })]])
	}) as unknown as EmitCtx['nodeMap'];
import { parseSpacingAddress } from '../../dsl/primitives/spacing.ts';

function makeCtx(overrides: Partial<EmitCtx> = {}): EmitCtx {
	return {
		ownerKind: 'test',
		nodeMap: {
			slotByRuleId: new Map(),
			nodeByRuleId: new Map(),
			nodes: new Map()
		} as unknown as EmitCtx['nodeMap'],
		wordMatcher: /^\w+$/,
		isWordChar: (c: string) => /\w/.test(c),
		isJoinPair: () => false,
		joins: NO_JOINS,
		externals: [],
		rules: {},
		visitingHelpers: new Set<string>(),
		emittedSlotNames: new Set(),
		...overrides
	};
}

/**
 * A minimal terminal value with `multiplicity: 'single'` so `isRequired`
 * returns `true` for test slots that represent required scalar fields.
 * Without this, `isRequired` conservatively returns `false` for empty
 * `values` arrays and the emitter wraps the slot in an `isPresent` guard.
 */
const SINGLE_REQUIRED_VALUE: NodeOrTerminal = {
	value: 'x',
	multiplicity: 'single'
};

function makeSlot(overrides: Partial<AssembledNonterminal>): AssembledNonterminal {
	return {
		name: 'value',
		propertyName: 'value',
		storageName: 'value',
		values: [SINGLE_REQUIRED_VALUE],
		paramName: 'value',
		hasTrailingDelimiter: false,
		hasLeadingDelimiter: false,
		...overrides
	} as AssembledNonterminal;
}

describe('emitRule — string', () => {
	it('returns string rule values verbatim', () => {
		const rule: StringRule = { type: STRING, value: 'fn' };
		expect(shown(rule, makeCtx())).toBe('fn');
	});

	it('leaves brace pairs alone — they collide with nothing', () => {
		// Only a real tag opener needs separating — see separateBraceFromTag.
		const rule: StringRule = { type: STRING, value: '{}' };
		expect(shown(rule, makeCtx())).toBe('{}');
	});
});

describe('emitRule — join arms', () => {
	const joins = { ...NO_JOINS, joinsPrevious: new Set(['rule:k:members.1', 'rule:k:root']), joinsNext: new Set(['rule:k:gone']), pairs: ['--'] };

	it("passes a rule's arms, its own and the ones it absorbed, to its first write", () => {
		const minus = { type: STRING, value: '-', id: 'rule:k:members.1', absorbedIds: ['rule:k:gone'] } as RenderRule;
		expect(emitRule(minus, makeCtx({ joins }))).toEqual([{ kind: 'text', text: '-', join: { previous: true, next: true } }]);
		const seq = { type: SEQ, id: 'rule:k:root', members: [{ type: STRING, value: '(', id: 'rule:k:members.0' }, { type: STRING, value: ')' }] } as RenderRule;
		expect(emitRule(seq, makeCtx({ joins }))[0]).toEqual({ kind: 'text', text: '(', join: { previous: true, next: false } });
		expect(emitRule({ type: STRING, value: '-', id: 'rule:k:other' } as RenderRule, makeCtx({ joins }))).toEqual([{ kind: 'text', text: '-' }]);
	});

	it('passes a slot the arms of every alternative it can hold, so a choice folded out of several sequences keeps them', () => {
		const slot = makeSlot({ name: 'operator', propertyName: 'operator', storageName: 'operator' });
		const nodeMap = { slotByRuleId: new Map([['test', new Map([['rule:k:other', slot]])]]), nodeByRuleId: new Map(), nodes: new Map() } as unknown as EmitCtx['nodeMap'];
		const folded = {
			type: CHOICE,
			id: 'rule:k:other',
			members: [
				{ type: SYMBOL, name: 'plus', id: 'rule:k:members.1' },
				{ type: SYMBOL, name: 'bang', id: 'rule:k:members.2' },
				{ type: SYMBOL, name: 'dash', id: 'rule:k:members.3', absorbedIds: ['rule:k:gone'] }
			]
		} as RenderRule;
		expect(emitRule(folded, makeCtx({ joins, nodeMap }))).toEqual([{ kind: 'slot', name: 'operator', join: { previous: true, next: true } }]);
	});
});

describe('emitRule — pattern', () => {
	it('throws naming its kind when its rule id is not among a slot of that kind', () => {
		const rule: PatternRule = { type: PATTERN, value: '[a-z]+', id: 'r-pattern' };
		expect(() => emitRule(rule, makeCtx())).toThrow(/PATTERN in kind 'test' has no slot: its rule id \(r-pattern\)/);
	});

	it("does not read a slot by the owner's sole slot or by its field name", () => {
		const slot = makeSlot({ storageName: 'body' });
		const fielded = { type: PATTERN, value: '[a-z]+', id: 'r-pattern', fieldName: 'body' } as PatternRule;
		expect(() => emitRule({ type: PATTERN, value: '[a-z]+' }, makeCtx({ nodeMap: ownedBy({ body: slot }) }))).toThrow(/has no slot/);
		expect(() => emitRule(fielded, makeCtx({ nodeMap: ownedBy({ body: slot }) }))).toThrow(/has no slot/);
	});

	it('reads the slot its rule id belongs to', () => {
		const slot = makeSlot({ name: 'body', propertyName: 'body', storageName: 'body' });
		const rule: PatternRule = { type: PATTERN, value: '[a-z]+', id: 'r-pattern' };
		const nodeMap = { slotByRuleId: new Map([['test', new Map([['r-pattern', slot]])]]), nodeByRuleId: new Map(), nodes: new Map() } as unknown as EmitCtx['nodeMap'];
		expect(shown(rule, makeCtx({ nodeMap }))).toBe('⟨body⟩');
	});
});

describe('emitRule — kind-gated literal', () => {
	// `for (init; cond; inc)`: the initializer is a choice of a declaration arm,
	// an expression arm followed by `;`, and an empty-statement arm. The slot
	// is emitted once and the `;` under a gate naming the expression arm's kinds.
	function forInitializer(): ChoiceRule {
		return {
			type: CHOICE,
			id: 'for_initializer',
			members: [
				{ type: SYMBOL, name: 'lexical_declaration', id: 'initializer', fieldName: 'initializer' } as SymbolRule,
				{
					type: SEQ,
					members: [{ type: SYMBOL, name: '_expressions', id: 'initializer', fieldName: 'initializer' } as SymbolRule, { type: STRING, value: ';' }]
				} as SeqRule,
				{ type: SYMBOL, name: 'empty_statement', id: 'initializer', fieldName: 'initializer' } as SymbolRule
			]
		} as ChoiceRule;
	}
	const slot = makeSlot({ name: 'initializer', storageName: 'initializer', propertyName: 'initializer', fieldName: 'initializer' });

	it('folds arms that share a slot and gates the arm literal on the arm kinds', () => {
		const ctx = makeCtx({ nodeMap: ownedBy({ initializer: slot }) });
		expect(shown(forInitializer(), ctx)).toBe('⟨initializer⟩⟨if initializer:_expressions⟩;⟨end⟩');
	});

	it('gates the literal inside a fielded choice by pushing the field onto the arms', () => {
		const rule: ChoiceRule = {
			type: CHOICE,
			id: 'condition',
			fieldName: 'condition',
			members: [
				{ type: SEQ, members: [{ type: SYMBOL, name: '_expressions', id: 'condition' } as SymbolRule, { type: STRING, value: ';' }] } as SeqRule,
				{ type: SYMBOL, name: 'empty_statement', id: 'condition' } as SymbolRule
			]
		} as ChoiceRule;
		const conditionSlot = makeSlot({ name: 'condition', storageName: 'condition', propertyName: 'condition', fieldName: 'condition' });
		const ctx = makeCtx({ nodeMap: ownedBy({ condition: conditionSlot }) });
		expect(shown(rule, ctx)).toBe('⟨condition⟩⟨if condition:_expressions⟩;⟨end⟩');
	});

	it('leaves a choice alone when an arm carries no slot', () => {
		const rule: ChoiceRule = {
			type: CHOICE,
			members: [
				{ type: SYMBOL, name: 'declaration_list', id: 'body', fieldName: 'body' } as SymbolRule,
				{ type: SEQ, members: [{ type: STRING, value: ';' }] } as SeqRule
			]
		} as ChoiceRule;
		const bodySlot = makeSlot({ name: 'body', storageName: 'body', propertyName: 'body', fieldName: 'body' });
		const ctx = makeCtx({ nodeMap: ownedBy({ body: bodySlot }) });
		expect(shown(rule, ctx)).not.toContain(':');
	});
});

describe('emitRule — count slot', () => {
	const counted = (name: string, text: string): AssembledNonterminal =>
		makeSlot({ name, storageName: name, propertyName: name, storageInfo: { kind: 'count', texts: [text], spelled: true, enumKinds: [], enumKindsById: new Map(), collapsesMultiplicity: true } } as Partial<AssembledNonterminal>);

	it('repeats an unnamed literal by its count', () => {
		const rule = { type: STRING, value: ',', id: 'comma', multiplicity: 'array' } as StringRule;
		expect(shown(rule, makeCtx({ nodeMap: ownedBy({ comma: counted('comma', ',') }) }))).toBe('⟨repeat comma⟩,⟨end⟩');
	});

	it('repeats a fielded literal by its count, though linking made it a reference to its token kind', () => {
		const rule = { type: SYMBOL, name: 'dot', literal: '.', id: 'level', fieldName: 'level', nonterminal: true, multiplicity: 'nonEmptyArray' } as SymbolRule;
		expect(shown(rule, makeCtx({ nodeMap: ownedBy({ level: counted('level', '.') }) }))).toBe('⟨repeat level⟩.⟨end⟩');
	});
});

describe('emitRule — enum', () => {
	it('emits the first member as a literal', () => {
		// PR-P: EnumRule is now ChoiceRule with all-STRING members.
		const rule: EnumRule = {
			type: CHOICE,
			members: [
				{ type: STRING, value: 'pub' },
				{ type: STRING, value: 'priv' }
			]
		};
		expect(shown(rule, makeCtx())).toBe('pub');
	});

	it('emits empty when the enum has no members', () => {
		const rule: EnumRule = { type: CHOICE, members: [] };
		expect(shown(rule, makeCtx())).toBe('');
	});
});

describe('emitRule — seq', () => {
	it('concatenates members', () => {
		const rule: SeqRule = {
			type: SEQ,
			members: [
				{ type: STRING, value: 'fn' },
				{ type: STRING, value: 'main' }
			]
		};
		expect(shown(rule, makeCtx())).toBe('fn main');
	});

	it('a whitespace-only STRING member is a token seam, the one seam at its flank (no join beside it)', () => {
		const rule: SeqRule = {
			type: SEQ,
			members: [
				{ type: STRING, value: 'fn' },
				{ type: STRING, value: ' ' },
				{ type: STRING, value: 'main' }
			]
		};
		expect(shown(rule, makeCtx())).toBe('fn⟨tokenSeam " "⟩main');
	});

	it('a whitespace-only STRING member of a lexed pattern is a lexeme seam: the token spells it', () => {
		const rule: SeqRule = {
			type: SEQ,
			members: [
				{ type: STRING, value: '#!' },
				{ type: STRING, value: '\n' }
			]
		};
		expect(shown(rule, makeCtx({ lexedTop: rule }))).toBe('#!⟨tokenSeam "\\n" lexeme⟩');
		expect(shown(rule, makeCtx())).toBe('#!⟨tokenSeam "\\n"⟩');
	});

	it('recurses into nested seqs, defaulting every undeclared literal seam to a space', () => {
		const rule: SeqRule = {
			type: SEQ,
			members: [
				{ type: STRING, value: '(' },
				{
					type: SEQ,
					members: [
						{ type: STRING, value: 'a' },
						{ type: STRING, value: 'b' }
					]
				},
				{ type: STRING, value: ')' }
			]
		};
		expect(shown(rule, makeCtx())).toBe('( a b )');
	});

	it('defaults a static literal seam to a space whether or not it is a merge hazard', () => {
		const hazardCtx = makeCtx({ isJoinPair: (l: string, r: string) => l === '.' && r === '=' });
		const hazard: SeqRule = {
			type: SEQ,
			members: [
				{ type: STRING, value: '..' },
				{ type: STRING, value: '=>' }
			]
		};
		expect(shown(hazard, hazardCtx)).toBe('.. =>');
		const benign: SeqRule = {
			type: SEQ,
			members: [
				{ type: STRING, value: '!' },
				{ type: STRING, value: '[' }
			]
		};
		expect(shown(benign, hazardCtx)).toBe('! [');
	});
});

// PR2 Task 3.B3 / phase-visibility-tightening: field / optional / repeat /
// repeat1 are WrapperPhase-only rule variants (types/rule.ts) that collapse
// to `never` under RenderRule — `emitRule` is now typed `(rule: RenderRule)`,
// so these shapes are unconstructible as arguments and the switch's former
// defensive throw arms were deleted as genuinely unreachable code. The
// wrapper-throw regression tests these used to cover are superseded by the
// type system itself (a FieldRule/OptionalRule/RepeatRule/Repeat1Rule value
// no longer typechecks as an emitRule argument at all).

// In RenderRule, field facts are leaf attributes on the inner symbol.
// emitRule dispatches to emitSymbol which reads fieldName / multiplicity.
describe('emitRule — symbol with fieldName attribute (RenderRule field path)', () => {
	it('emits a scalar slot when fieldName is set and no multiplicity', () => {
		const rule: SymbolRule = {
			type: SYMBOL,
			name: 'identifier',
			id: 'r1',
			fieldName: 'name'
		};
		const slot = makeSlot({ name: 'name', propertyName: 'name', storageName: 'name' });
		const ctx = makeCtx({
			nodeMap: {
				slotByRuleId: new Map([['test', new Map([['r1', slot]])]]),
				nodeByRuleId: new Map(),
				nodes: new Map()
			} as unknown as EmitCtx['nodeMap']
		});
		expect(shown(rule, ctx)).toBe('⟨name⟩');
	});

	it('emits a list slot when fieldName is set and multiplicity is array', () => {
		const rule: SymbolRule = {
			type: SYMBOL,
			name: 'expression',
			id: 'r2',
			fieldName: 'args',
			multiplicity: 'array'
		};
		const slot = makeSlot({ name: 'args', propertyName: 'args', storageName: 'args' });
		const ctx = makeCtx({
			nodeMap: {
				slotByRuleId: new Map([['test', new Map([['r2', slot]])]]),
				nodeByRuleId: new Map(),
				nodes: new Map()
			} as unknown as EmitCtx['nodeMap']
		});
		// The default list separator is empty — the render-time writer
		// supplies word-word seam spaces. staticListInterior classifies this
		// interior for the census (the 'x' value's edges are word-class both
		// sides) but never changes emission: baking the owed space is
		// blocked until trailing-trivia edges are modeled (see its doc).
		expect(shown(rule, ctx)).toBe('⟨args⟩');
	});

	it('uses the separator attribute when emitting a list slot', () => {
		const rule: SymbolRule = {
			type: SYMBOL,
			name: 'expression',
			id: 'r3',
			fieldName: 'args',
			multiplicity: 'array',
			separator: { value: { type: STRING, value: ', ' } }
		};
		const slot = makeSlot({ name: 'args', propertyName: 'args', storageName: 'args' });
		const ctx = makeCtx({
			nodeMap: {
				slotByRuleId: new Map([['test', new Map([['r3', slot]])]]),
				nodeByRuleId: new Map(),
				nodes: new Map()
			} as unknown as EmitCtx['nodeMap']
		});
		expect(shown(rule, ctx)).toBe('⟨args⟩');
	});

	it('emits a conditional slot when multiplicity is optional', () => {
		const rule: SymbolRule = {
			type: SYMBOL,
			name: 'expression',
			id: 'r4',
			fieldName: 'value',
			multiplicity: 'optional'
		};
		const slot = makeSlot({ name: 'value', propertyName: 'value', storageName: 'value' });
		const ctx = makeCtx({
			nodeMap: {
				slotByRuleId: new Map([['test', new Map([['r4', slot]])]]),
				nodeByRuleId: new Map(),
				nodes: new Map()
			} as unknown as EmitCtx['nodeMap']
		});
		expect(shown(rule, ctx)).toBe('⟨if value⟩⟨value⟩⟨end⟩');
	});

	it('throws naming its kind when its rule id is among no slot of that kind', () => {
		const rule: SymbolRule = { type: SYMBOL, name: 'identifier', id: 'r-field', fieldName: 'field_name' };
		expect(() => emitRule(rule, makeCtx())).toThrow(/SYMBOL in kind 'test' has no slot: its rule id \(r-field\)/);
	});

	it('a fielded choice throws the same way', () => {
		const rule = { type: CHOICE, id: 'r-choice', fieldName: 'field_name', members: [{ type: SYMBOL, name: 'a' }, { type: SYMBOL, name: 'b' }] } as unknown as ChoiceRule;
		expect(() => emitRule(rule, makeCtx())).toThrow(/CHOICE in kind 'test' has no slot: its rule id \(r-choice\)/);
	});
});

describe('emitRule — symbol', () => {
	it('emits a slot when a slot back-pointer exists', () => {
		const rule: SymbolRule = { type: SYMBOL, name: 'expression', id: 's1' };
		const slot = makeSlot({
			name: 'expression',
			propertyName: 'expression',
			storageName: 'expression'
		});
		const ctx = makeCtx({
			nodeMap: {
				slotByRuleId: new Map([['test', new Map([['s1', slot]])]]),
				nodeByRuleId: new Map(),
				nodes: new Map()
			} as unknown as EmitCtx['nodeMap']
		});
		expect(shown(rule, ctx)).toBe('⟨expression⟩');
	});

	it('emits the literal for a link-synthesized symbol', () => {
		// (debt PR-P1) `SymbolRule.source` (top-level) is deleted; emitSymbol
		// now keys on the STRUCTURAL `literal` field alone (link.ts's
		// `canonicalizeRuleLiterals` is the sole writer, and it always sets
		// `literal` together with `metadata.symbolSource: 'link'`, so
		// `literal !== undefined` is the exact same condition).
		const rule: SymbolRule = {
			type: SYMBOL,
			name: '_kw_async',
			literal: 'async'
		};
		expect(shown(rule, makeCtx())).toBe('async');
	});

	it('falls through to scalar-slot emission for a symbol tagged link-sourced but with no literal', () => {
		// (debt PR-P1) This case is UNREACHABLE from the live pipeline —
		// link.ts's one writer of `metadata.symbolSource: 'link'` always sets
		// `literal` alongside it — but exercises the boundary directly to
		// prove emitSymbol does NOT branch on the opaque `metadata` bag: with
		// `literal` absent, it must fall through past the literal-emission
		// branch to ordinary scalar-slot handling, regardless of metadata.
		const rule: SymbolRule = {
			type: SYMBOL,
			name: '_kw_void',
			annotations: makeAnnotations({ symbolSource: 'link' })
		};
		// Fallback: bare kind-named scalar slot, name.replace(/^_+/, '') —
		// strips only the leading underscore, not the `kw_` prefix.
		expect(shown(rule, makeCtx())).toBe('⟨kw_void⟩');
	});

	it('inlines a hidden helper rule when present in ctx.rules', () => {
		// emitSymbol's ctx.rules fallback requires `inline: true` (RuleBase's
		// per-ref inline decision — real rules get this stamped at construction
		// for hidden (`_`-prefixed) names; this hand-built literal must set it
		// explicitly to exercise the same path).
		const helperBody: StringRule = { type: STRING, value: 'pub(crate)' };
		const rule: SymbolRule = { type: SYMBOL, name: '_visibility', inline: true };
		const ctx = makeCtx({ rules: { _visibility: helperBody } });
		expect(shown(rule, ctx)).toBe('pub(crate)');
	});

	it('falls back to the kind-named slot when no slot back-pointer or helper exists', () => {
		const rule: SymbolRule = { type: SYMBOL, name: 'identifier' };
		expect(shown(rule, makeCtx())).toBe('⟨identifier⟩');
	});
});

// In RenderRule, optional wrapping is a leaf attribute (multiplicity: 'optional')
// on the inner symbol. The optional wrapper rule itself no longer appears in
// RenderRule input (throws defensively — see "wrapper types throw" suite above).
// The RenderRule path for conditional slots is tested in the fieldName suite
// (multiplicity: 'optional') and the symbol suite (multiplicity: 'optional').

// In RenderRule, repeat wrapping is a leaf attribute (multiplicity: 'array' or
// 'nonEmptyArray', separator) on the inner symbol. The repeat / repeat1 wrapper
// rule types no longer appear in RenderRule input (throw defensively — see
// "wrapper types throw" suite above).
// The RenderRule path for list slots is tested in the fieldName suite
// (multiplicity: 'array' + separator) and the symbol suite (array multiplicity).

// List-slot behavior on the symbol path (via multiplicity='array' attribute):
describe('emitRule — symbol with multiplicity array (RenderRule repeat path)', () => {
	it('emits a list slot with default separator when multiplicity is array', () => {
		const rule: SymbolRule = {
			type: SYMBOL,
			name: 'item',
			id: 'r10',
			multiplicity: 'array'
		};
		const slot = makeSlot({ name: 'item', propertyName: 'item', storageName: 'item' });
		const ctx = makeCtx({
			nodeMap: {
				slotByRuleId: new Map([['test', new Map([['r10', slot]])]]),
				nodeByRuleId: new Map(),
				nodes: new Map()
			} as unknown as EmitCtx['nodeMap']
		});
		// isMultiple(slot) is false (one 'single' value), multiplicity=array
		// → list form. Census-classified, emission unchanged (see the
		// fieldName suite's comment).
		expect(shown(rule, ctx)).toBe('⟨item⟩');
	});

	it('keeps the empty separator and the runtime writer when edges are unknown', () => {
		const rule: SymbolRule = {
			type: SYMBOL,
			name: 'item',
			id: 'r11',
			multiplicity: 'array'
		};
		// A node-ref to an UNRESOLVED target: edge chars underivable, so the
		// interior stays with the runtime SpacingWriter.
		const slot = makeSlot({
			name: 'item',
			propertyName: 'item',
			storageName: 'item',
			values: [{ node: { kind: 'unresolved-ref', name: 'mystery' }, multiplicity: 'single' } as NodeOrTerminal]
		});
		const ctx = makeCtx({
			nodeMap: {
				slotByRuleId: new Map([['test', new Map([['r11', slot]])]]),
				nodeByRuleId: new Map(),
				nodes: new Map()
			} as unknown as EmitCtx['nodeMap']
		});
		expect(shown(rule, ctx)).toBe('⟨item⟩');
	});

	it('honours the separator attribute when emitting a list slot', () => {
		const rule: SymbolRule = {
			type: SYMBOL,
			name: 'item',
			id: 'r11',
			multiplicity: 'array',
			separator: { value: { type: STRING, value: ',' } }
		};
		const slot = makeSlot({ name: 'item', propertyName: 'item', storageName: 'item' });
		const ctx = makeCtx({
			nodeMap: {
				slotByRuleId: new Map([['test', new Map([['r11', slot]])]]),
				nodeByRuleId: new Map(),
				nodes: new Map()
			} as unknown as EmitCtx['nodeMap']
		});
		expect(shown(rule, ctx)).toBe('⟨item⟩');
	});

	it('uses joinWithTrailing when trailing separator flag is set via structured separator', () => {
		const rule: SymbolRule = {
			type: SYMBOL,
			name: 'item',
			id: 'r12',
			multiplicity: 'array',
			separator: { value: { type: STRING, value: ',' }, trailing: 'mandatory' }
		};
		const slot = makeSlot({ name: 'item', propertyName: 'item', storageName: 'item' });
		const ctx = makeCtx({
			nodeMap: {
				slotByRuleId: new Map([['test', new Map([['r12', slot]])]]),
				nodeByRuleId: new Map(),
				nodes: new Map()
			} as unknown as EmitCtx['nodeMap']
		});
		expect(shown(rule, ctx)).toBe('⟨item⟩');
	});
});

describe('emitRule — choice', () => {
	it('emits the first branch text for a homogeneous choice', () => {
		const rule: ChoiceRule = {
			type: CHOICE,
			members: [
				{ type: STRING, value: '+' },
				{ type: STRING, value: '-' }
			]
		};
		expect(shown(rule, makeCtx())).toBe('+');
	});

	it('skips empty branches and emits the first non-empty one', () => {
		// A nested empty CHOICE (zero members) is the reliably-empty fixture
		// here — PATTERN no longer emits '' (it emits an unnamed content slot
		// reference; see the 'emitRule — pattern' suite above), so it can't
		// stand in for "an arm that produces no output" anymore.
		const rule: ChoiceRule = {
			type: CHOICE,
			members: [
				{ type: CHOICE, members: [] },
				{ type: STRING, value: '*' }
			]
		};
		expect(shown(rule, makeCtx())).toBe('*');
	});

	it('returns empty when no branch produces output', () => {
		const rule: ChoiceRule = {
			type: CHOICE,
			members: [
				{ type: CHOICE, members: [] },
				{ type: CHOICE, members: [] }
			]
		};
		expect(shown(rule, makeCtx())).toBe('');
	});
});

describe('emitRule — structural whitespace', () => {
	it('emits an indent as its own depth node', () => {
		const rule: IndentRule = { type: INDENT };
		expect(shown(rule, makeCtx())).toBe('⟨indent⟩');
	});

	it('emits a dedent as its own depth node', () => {
		const rule: DedentRule = { type: DEDENT };
		expect(shown(rule, makeCtx())).toBe('⟨dedent⟩');
	});

	it('emits a newline as plain text, not a depth node', () => {
		const rule: NewlineRule = { type: NEWLINE };
		expect(shown(rule, makeCtx())).toBe('\n');
	});
});

describe('emitRule — exhaustive default', () => {
	it('returns empty for supertype rules (handled by per-modelType emit instead)', () => {
		const rule: Rule = {
			type: SUPERTYPE,
			name: '_expression',
			subtypes: [{ type: SYMBOL, name: 'binary_expression' }]
		};
		expect(shown(rule, makeCtx())).toBe('');
	});
});

describe('emitRule — tag-boundary seams', () => {
	// The fixed×fixed join already bakes the writer's invariant into literal
	// text. A tag boundary whose BOTH edge classes are statically known has
	// a constant outcome under the same invariant, so it is baked too; a
	// boundary with a `varies` edge stays glued for the runtime writer.
	const slot = makeSlot({ name: 'left', propertyName: 'left', storageName: 'left' });
	const nodeMap = {
		slotByRuleId: new Map([['test', new Map([['r-left', slot]])]]),
		nodeByRuleId: new Map(),
		nodes: new Map()
	} as unknown as EmitCtx['nodeMap'];
	const seq = (kind: string): SeqRule => ({
		type: SEQ,
		members: [
			{ type: STRING, value: 'type' },
			{ type: SYMBOL, name: kind, id: 'r-left', fieldName: 'left' }
		]
	});

	it('bakes the space when both edge classes are statically word-class', () => {
		const ctx = makeCtx({ nodeMap, rules: { identifier: { type: PATTERN, value: '[a-z]+' } } });
		expect(shown(seq('identifier'), ctx)).toBe('type ⟨left⟩');
	});

	it('leaves the boundary glued when the slot edge varies', () => {
		const ctx = makeCtx({
			nodeMap,
			rules: {
				operand: {
					type: CHOICE,
					members: [
						{ type: PATTERN, value: '[a-z]+' },
						{
							type: SEQ,
							members: [
								{ type: STRING, value: '(' },
								{ type: STRING, value: ')' }
							]
						}
					]
				}
			}
		});
		expect(shown(seq('operand'), ctx)).toBe('type⟨left⟩');
	});
});

function seamChoice(label: string): ChoiceRule {
	return {
		type: CHOICE,
		nonterminal: true,
		fieldName: label,
		members: [
			['_tight', 'tight'],
			['_space', 'space'],
			['_newline', 'newline'],
			['_blankline', 'blankline']
		].map(([name, arm], i) => ({
			type: SYMBOL,
			name,
			nonterminal: true,
			spacing: parseSpacingAddress(label), arm, ...(i === 0 ? { default: true } : {})
		}))
	} as unknown as ChoiceRule;
}

describe('emitRule — token seams', () => {
	it('prints a seam choice as a seam node between its neighbours', () => {
		const rule = { type: SEQ, members: [{ type: STRING, value: 'fn' }, seamChoice('lparen_before'), { type: STRING, value: '(' }] } as unknown as SeqRule;
		expect(shown(rule, makeCtx())).toBe('fn⟨seam lparen_before⟩(');
	});

	it('lets the seam replace a statically spaced seam, and places two seams on one boundary in order', () => {
		const hazardCtx = makeCtx({ isJoinPair: (l: string, r: string) => l === '.' && r === '=' });
		const spaced = { type: SEQ, members: [{ type: STRING, value: '..' }, seamChoice('eq_before'), { type: STRING, value: '=>' }] } as unknown as SeqRule;
		expect(shown(spaced, hazardCtx)).toBe('..⟨seam eq_before⟩=>');
		const two = { type: SEQ, members: [{ type: STRING, value: ')' }, seamChoice('rparen_after'), seamChoice('lbrace_before'), { type: STRING, value: '{' }] } as unknown as SeqRule;
		expect(shown(two, makeCtx())).toBe(')⟨seam rparen_after⟩⟨seam lbrace_before⟩{');
	});

	it('keeps a seam that ends up first when the member before it renders nothing', () => {
		const rule = { type: SEQ, members: [{ type: STRING, value: ';', multiplicity: 'optional' }, seamChoice('lparen_before'), { type: STRING, value: '(' }] } as unknown as SeqRule;
		expect(shown(rule, makeCtx())).toBe('⟨seam lparen_before⟩(');
	});

	it('peels a seam at the edge of a nested group so it stands in for a statically spaced boundary', () => {
		const hazardCtx = makeCtx({ isJoinPair: (l: string, r: string) => l === '.' && r === '=' });
		const group = { type: SEQ, members: [seamChoice('eq_before'), { type: STRING, value: '=>' }, { type: STRING, value: 'x' }], staticSeamBefore: 'spaced' } as unknown as SeqRule;
		const rule = { type: SEQ, members: [{ type: STRING, value: '..' }, group] } as unknown as SeqRule;
		expect(shown(rule, hazardCtx)).toBe('..⟨seam eq_before⟩=> x');
	});

	it('writes no adjacent mark after a token seam: the token seam already holds that boundary', () => {
		const member = (name: string) => ({ type: SYMBOL, name, id: name, fieldName: name, nonterminal: true });
		const rule = { type: SEQ, members: [member('condition'), { type: STRING, value: '\n' }, member('items')] } as unknown as SeqRule;
		const slots = Object.fromEntries(['condition', 'items'].map((name) => [name, makeSlot({ name, propertyName: name, storageName: name })]));
		expect(shown(rule, makeCtx({ nodeMap: ownedBy(slots) }))).not.toContain('adjacent');
	});

	it('writes no adjacent mark inside a trailing gate that ends in a token seam', () => {
		const member = (name: string) => ({ type: SYMBOL, name, id: name, fieldName: name, nonterminal: true });
		const newline = { type: STRING, value: '\n' };
		const rule = {
			type: SEQ,
			members: [member('condition'), { type: SEQ, multiplicity: 'optional', members: [member('mid'), newline] }, { ...member('items'), staticSeamBefore: 'glued' }]
		} as unknown as SeqRule;
		const slots = Object.fromEntries(
			['condition', 'mid', 'items'].map((name) => [name, makeSlot({ name, propertyName: name, storageName: name, ...(name === 'mid' ? { values: [{ value: 'x', multiplicity: 'optional' }] as never } : {}) })])
		);
		const shownBody = shown(rule, makeCtx({ nodeMap: ownedBy(slots) }));
		expect(shownBody).toContain('tokenSeam');
		expect(shownBody).not.toContain('adjacent');
	});

	it('still writes an adjacent mark inside a trailing gate that ends in a slot', () => {
		const member = (name: string) => ({ type: SYMBOL, name, id: name, fieldName: name, nonterminal: true });
		const rule = {
			type: SEQ,
			members: [member('condition'), { type: SEQ, multiplicity: 'optional', members: [member('mid')] }, { ...member('items'), staticSeamBefore: 'glued' }]
		} as unknown as SeqRule;
		const slots = Object.fromEntries(
			['condition', 'mid', 'items'].map((name) => [name, makeSlot({ name, propertyName: name, storageName: name, ...(name === 'mid' ? { values: [{ value: 'x', multiplicity: 'optional' }] as never } : {}) })])
		);
		expect(shown(rule, makeCtx({ nodeMap: ownedBy(slots) }))).toContain('⟨adjacent⟩');
	});

	describe('a glued slot after gates that may end in a token seam', () => {
		const member = (name: string) => ({ type: SYMBOL, name, id: name, fieldName: name, nonterminal: true });
		const newline = { type: STRING, value: '\n' };
		const optional = (...members: unknown[]) => ({ type: SEQ, multiplicity: 'optional', members });
		const required = new Set(['condition', 'items']);
		const slots = Object.fromEntries(
			['condition', 'mid', 'other', 'last', 'items'].map((name) => [
				name,
				makeSlot({ name, propertyName: name, storageName: name, ...(required.has(name) ? {} : { values: [{ value: 'x', multiplicity: 'optional' }] as never }) })
			])
		);
		const rendered = (body: Body, present: ReadonlySet<string>): string[] =>
			body.flatMap((node) => {
				if (node.kind === 'if') {
					const arm = node.arms.find((candidate) => present.has(candidate.test));
					return rendered(arm?.body ?? node.fallback ?? [], present);
				}
				if (node.kind === 'slot') return present.has(node.name) ? [node.name] : [];
				return node.kind === 'tokenSeam' || node.kind === 'adjacent' ? [node.kind] : [];
			});
		const bodyOf = (...members: unknown[]): Body => emitRule({ type: SEQ, members: [member('condition'), ...members, { ...member('items'), staticSeamBefore: 'glued' }] } as unknown as RenderRule, makeCtx({ nodeMap: ownedBy(slots) }));
		const with_ = (...names: string[]) => new Set(['condition', 'items', ...names]);

		it('has the seam or the mark hold the boundary, one each, through a gate inside a gate', () => {
			const body = bodyOf(optional(member('mid'), optional(member('other'), newline)));
			expect(rendered(body, with_('mid', 'other'))).toEqual(['condition', 'mid', 'other', 'tokenSeam', 'items']);
			expect(rendered(body, with_('mid'))).toEqual(['condition', 'mid', 'adjacent', 'items']);
		});

		it('does so three gates deep', () => {
			const body = bodyOf(optional(member('mid'), optional(member('other'), optional(member('last'), newline))));
			expect(rendered(body, with_('mid', 'other', 'last'))).toEqual(['condition', 'mid', 'other', 'last', 'tokenSeam', 'items']);
			expect(rendered(body, with_('mid', 'other'))).toEqual(['condition', 'mid', 'other', 'adjacent', 'items']);
			expect(rendered(body, with_('mid'))).toEqual(['condition', 'mid', 'adjacent', 'items']);
		});

		it('takes the seam of an earlier gate when the last gate is absent', () => {
			const body = bodyOf(optional(member('mid'), optional(member('other'), newline), optional(member('last'), newline)));
			expect(rendered(body, with_('mid', 'other'))).toEqual(['condition', 'mid', 'other', 'tokenSeam', 'items']);
			expect(rendered(body, with_('mid', 'last'))).toEqual(['condition', 'mid', 'last', 'tokenSeam', 'items']);
			expect(rendered(body, with_('mid'))).toEqual(['condition', 'mid', 'adjacent', 'items']);
		});

		it('takes the seam of an earlier gate when a last gate holding only a slot is absent', () => {
			const body = bodyOf(optional(member('mid'), optional(member('other'), newline), optional(member('last'))));
			expect(rendered(body, with_('mid', 'other'))).toEqual(['condition', 'mid', 'other', 'tokenSeam', 'items']);
			expect(rendered(body, with_('mid', 'other', 'last'))).toEqual(['condition', 'mid', 'other', 'tokenSeam', 'last', 'adjacent', 'items']);
			expect(rendered(body, with_('mid', 'last'))).toEqual(['condition', 'mid', 'last', 'adjacent', 'items']);
			expect(rendered(body, with_('mid'))).toEqual(['condition', 'mid', 'adjacent', 'items']);
		});

		it('keeps one mark after an inner gate that ends in a slot', () => {
			const body = bodyOf(optional(member('mid'), optional(member('other'))));
			expect(rendered(body, with_('mid', 'other'))).toEqual(['condition', 'mid', 'other', 'adjacent', 'items']);
			expect(rendered(body, with_('mid'))).toEqual(['condition', 'mid', 'adjacent', 'items']);
		});
	});

	it('leaves a boundary to the seams a choice slot writes in its arms, over a stamped static join', () => {
		const slotted = (members: readonly unknown[]) => {
			const choice = { type: CHOICE, id: 'kind', fieldName: 'kind', nonterminal: true, members };
			const object = { type: SYMBOL, name: 'object', id: 'object', fieldName: 'object', nonterminal: true, staticSeamBefore: 'glued' };
			const rule = { type: SEQ, members: [choice, object] } as unknown as SeqRule;
			const slots = ['kind', 'object'].map((name) => [name, makeSlot({ name, propertyName: name, storageName: name })] as const);
			const nodeMap = { slotByRuleId: new Map([['test', new Map(slots)]]), nodeByRuleId: new Map(), nodes: new Map() };
			return shown(rule, makeCtx({ nodeMap: nodeMap as unknown as EmitCtx['nodeMap'] }));
		};
		const seamed = (text: string) => ({ type: SEQ, nonterminal: true, members: [{ type: STRING, value: text }, seamChoice(`${text}_after`)] });
		expect(slotted([seamed('with'), seamed('assert')])).toBe('⟨kind⟩⟨object⟩');
		expect(slotted([{ type: STRING, value: 'with' }, { type: STRING, value: 'assert' }])).toBe('⟨kind⟩⟨adjacent⟩⟨object⟩');
	});

	it('never picks a seam choice as the conditional key of an optional seq', () => {
		const rule = {
			type: SEQ,
			multiplicity: 'optional',
			members: [{ type: STRING, value: '->' }, seamChoice('arrow_after'), { type: SYMBOL, name: 'ret', id: 'ret', fieldName: 'ret', nonterminal: true }]
		} as unknown as SeqRule;
		expect(shown(rule, makeCtx({ nodeMap: ownedBy({ ret: makeSlot({ name: 'ret', propertyName: 'ret', storageName: 'ret' }) }) }))).toBe('⟨if ret⟩->⟨seam arrow_after⟩⟨ret⟩⟨end⟩');
	});

	it('never picks a list flank as the conditional key of an optional seq', () => {
		const flank = (side: string) => {
			const choice = seamChoice(`bounds_${side}`) as unknown as { members: { annotations: object }[] };
			return { ...choice, members: choice.members.map((m) => ({ ...m, annotations: { ...m.annotations, spacing: { at: 'flank', side } } })) };
		};
		const list = { type: SEQ, nonterminal: true, members: [flank('start'), { type: SYMBOL, name: 'bound', id: 'bounds', fieldName: 'bounds', nonterminal: true, multiplicity: 'array' }, flank('end')] };
		const rule = { type: SEQ, multiplicity: 'optional', members: [{ type: STRING, value: ':' }, list] } as unknown as SeqRule;
		expect(shown(rule, makeCtx({ nodeMap: ownedBy({ bounds: makeSlot({ name: 'bounds', propertyName: 'bounds', storageName: 'bounds' }) }) }))).toMatch(/^⟨if bounds⟩/);
	});
});
