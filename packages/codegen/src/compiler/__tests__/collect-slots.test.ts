/**
 * Tests for `collectSlots` — the nonterminal-node slot enumeration that
 * replaces the `deriveSlotsRaw` fold/merge/effectiveMultiplicity walker.
 *
 * Model (spec §2): walk a wrapper-free RenderRule; emit ONE
 * AssembledNonterminal per `nonterminal` node.
 *  - symbol / choice / pattern / enum (or push-down-stamped) → 1 slot.
 *  - choice = ONE union slot — arms are NOT recursed into separate slots.
 *  - seq → flatMap member slots (distribute; seq itself emits none).
 *  - non-nonterminal leaf → [].
 *
 * Witnesses are run through `flatten` first (production feeds
 * `collectSlots` wrapper-free input).
 */

import { CHOICE, FIELD, OPTIONAL, REPEAT, REPEAT1, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, it, expect, afterEach } from 'vitest';
import { collectSlots, setUnnamedChoiceWarner } from '../collect-slots.ts';
import { flatten } from '../flatten.ts';
import { AssembleDiagnosticsCollector, isTerminalValue } from '../model/node-map.ts';
import type { Rule } from '@semmetree/model/rule';

const sym = (name: string): Rule<'link'> => ({ type: SYMBOL, name });
const str = (value: string): Rule<'link'> => ({ type: STRING, value });

function slots(rule: Rule<'link'>) {
	return collectSlots(flatten(rule) as Rule, undefined, { kindEntries: [] });
}

describe('collectSlots — nonterminal-node enumeration', () => {
	afterEach(() => {
		// Restore the default console.warn-backed warner between tests.
		setUnnamedChoiceWarner((kind) => console.warn(`unnamed choice slot found in branch '${kind ?? '(unknown)'}'`));
	});

	it('field(body, symbol) → one body slot', () => {
		const out = slots({ type: FIELD, name: 'body', content: sym('_suite') });
		expect(out).toHaveLength(1);
		expect(out[0]!.name).toBe('body');
		expect(out[0]!.storageName).toBe('body');
		expect(out[0]!.values).toHaveLength(1);
		expect(out[0]!.values[0]!.multiplicity).toBe('single');
	});

	it('field(modifiers, repeat(string)) → one array slot (enum)', () => {
		// A repeat(terminal) becomes an array slot named via the field wrapper
		// here. A BARE unnamed `repeat(',')` (no field wrapper) also produces
		// one array slot today — see 'bare unnamed repeat(string)' below;
		// `nonterminal` is the sole authoritative slot signal, not "has a name
		// source" (that used to be the elision rule, no longer is).
		const out = slots({ type: FIELD, name: 'modifiers', content: { type: REPEAT, content: str('kw') } });
		expect(out).toHaveLength(1);
		expect(out[0]!.name).toBe('modifiers');
		expect(out[0]!.values.every((v) => v.multiplicity === 'array')).toBe(true);
	});

	it('bare unnamed repeat(string) → one unnamed slot (nonterminal is the sole slot signal)', () => {
		// Since wrapper-deletion's separator-sub-rule recursion (PR-S task 4),
		// flatten stamps `nonterminal: true` on this STRING regardless of
		// field-name presence — `nonterminal` is the sole authoritative slot
		// signal (flatten is its sole deriver), not "has a name source".
		// This feeds separator-kind/flank detection for AssembledList.
		const out = slots({ type: REPEAT, content: str(',') });
		expect(out).toHaveLength(1);
		expect(out[0]!.values.every((v) => v.multiplicity === 'array')).toBe(true);
	});

	it('optional(string) → [] (no slot)', () => {
		const out = slots({ type: OPTIONAL, content: str(',') });
		expect(out).toHaveLength(0);
	});

	it('optional(symbol) → one optional slot', () => {
		const out = slots({ type: OPTIONAL, content: sym('y') });
		expect(out).toHaveLength(1);
		expect(out[0]!.values[0]!.multiplicity).toBe('optional');
	});

	it('bare string leaf → [] (terminal, no slot)', () => {
		const out = slots(str(','));
		expect(out).toHaveLength(0);
	});

	it('comparison_operator inner seq: operators choice NOT folded into operand slot', () => {
		// seq{f:comparators, m:nonEmpty}( choice{f:operators}, symbol(primary_expression) )
		// → operators slot (choice) + a symbol slot; operators NOT folded in.
		const inner: Rule<'link'> = {
			type: REPEAT1,
			content: {
				type: SEQ,
				members: [
					{
						type: FIELD,
						name: 'operators',
						content: {
							type: CHOICE,
							members: [str('<'), str('<='), str('=='), str('>')]
						}
					},
					sym('primary_expression')
				]
			}
		};
		const out = collectSlots(flatten(inner) as Rule, undefined, { kindEntries: [] });
		const names = out.map((s) => s.name);
		// operators is its OWN slot — not merged into the symbol slot.
		expect(names).toContain('operators');
		// the symbol member is its own distinct slot.
		expect(out.length).toBe(2);
		const operators = out.find((s) => s.name === 'operators')!;
		// operators slot holds the literal union (terminals), not folded away.
		expect(operators.values.every((v) => isTerminalValue(v))).toBe(true);
		expect(operators.values.map((v) => (v as { value: string }).value)).toEqual(['<', '<=', '==', '>']);
	});

	it('unnamed top-level choice → content slot + warning', () => {
		const warned: (string | undefined)[] = [];
		setUnnamedChoiceWarner((k) => warned.push(k));
		const rule: Rule<'link'> = { type: CHOICE, members: [sym('a'), sym('b')] };
		const out = collectSlots(flatten(rule) as Rule, 'my_kind', { kindEntries: [] });
		expect(out).toHaveLength(1);
		expect(out[0]!.name).toBe('content');
		expect(warned).toEqual(['my_kind']);
	});

	it('field-named choice → fieldName slot, no warning', () => {
		const warned: (string | undefined)[] = [];
		setUnnamedChoiceWarner((k) => warned.push(k));
		const rule: Rule<'link'> = { type: FIELD, name: 'value', content: { type: CHOICE, members: [sym('a'), sym('b')] } };
		const out = collectSlots(flatten(rule) as Rule, 'my_kind', { kindEntries: [] });
		expect(out).toHaveLength(1);
		expect(out[0]!.name).toBe('value');
		expect(warned).toEqual([]);
	});

	it('seq distributes — two symbol members → two slots', () => {
		const rule: Rule<'link'> = {
			type: SEQ,
			members: [
				{ type: FIELD, name: 'left', content: sym('a') },
				{ type: FIELD, name: 'right', content: sym('b') }
			]
		};
		const out = collectSlots(flatten(rule) as Rule, undefined, { kindEntries: [] });
		expect(out.map((s) => s.name)).toEqual(['left', 'right']);
	});

	it('structural choice, same arm: two unnamed same-kind members stay distinct (no silent merge)', () => {
		// choice( seq(field('op'), sym('identifier'), sym('identifier')) ) — a single
		// structural arm containing two unnamed references to `identifier`. Before
		// the fix, mergeByName (invoked once per arm) would union these into ONE
		// 'identifier' slot with 2 values. After the fix, they must remain 2 separate
		// slot entries (both named 'identifier') so a downstream storageName-collision
		// check can see there were really two structurally distinct positions.
		const rule: Rule<'link'> = {
			type: CHOICE,
			members: [
				{
					type: SEQ,
					members: [{ type: FIELD, name: 'op', content: str('+') }, sym('identifier'), sym('identifier')]
				}
			]
		};
		const out = collectSlots(flatten(rule) as Rule, undefined, { kindEntries: [] });
		const identifierSlots = out.filter((s) => s.name === 'identifier');
		expect(identifierSlots).toHaveLength(2);
		expect(identifierSlots[0]!.values).toHaveLength(1);
		expect(identifierSlots[1]!.values).toHaveLength(1);
	});

	it('structural choice, same arm: two NAMED same-field slots still merge (unchanged legitimate case)', () => {
		// Two field('label', ...) occurrences within one arm ARE the same semantic
		// slot (e.g. a repeated-reference pattern) — merging must still happen when
		// both sides carry a real fieldName.
		const rule: Rule<'link'> = {
			type: CHOICE,
			members: [
				{
					type: SEQ,
					members: [
						{ type: FIELD, name: 'label', content: sym('a') },
						{ type: FIELD, name: 'op', content: str('+') },
						{ type: FIELD, name: 'label', content: sym('b') }
					]
				}
			]
		};
		const out = collectSlots(flatten(rule) as Rule, undefined, { kindEntries: [] });
		const labelSlots = out.filter((s) => s.name === 'label');
		expect(labelSlots).toHaveLength(1);
		expect(labelSlots[0]!.values).toHaveLength(2);
	});

	it('structural choice, across arms: two unnamed same-kind slots in different arms stay distinct (no silent merge)', () => {
		// arm 1: seq(field('op'), sym('identifier')) ; arm 2: seq(field('op'), sym('identifier'), sym('identifier'))
		// mergeChoiceArms must not collapse the unnamed 'identifier' slots from
		// different arms into one presence-counted/relaxed-to-optional slot.
		const rule: Rule<'link'> = {
			type: CHOICE,
			members: [
				{ type: SEQ, members: [{ type: FIELD, name: 'op', content: str('+') }, sym('identifier')] },
				{
					type: SEQ,
					members: [{ type: FIELD, name: 'op', content: str('-') }, sym('identifier'), sym('identifier')]
				}
			]
		};
		const out = collectSlots(flatten(rule) as Rule, undefined, { kindEntries: [] });
		const identifierSlots = out.filter((s) => s.name === 'identifier');
		expect(identifierSlots.length).toBeGreaterThanOrEqual(2);
	});

	it('structural choice, across arms: unnamed slot present in only ONE arm becomes optional (polymorph-form-sibling shape)', () => {
		// arm 1: seq(field('op'), sym('trait_form_marker')) — trait_form_marker ONLY here
		// arm 2: seq(field('op'), sym('other'))              — trait_form_marker absent
		// Mirrors the real function_type shape (fn_form/trait_form each appear in
		// exactly one arm). Must relax to optional, not stay required.
		const rule: Rule<'link'> = {
			type: CHOICE,
			members: [
				{ type: SEQ, members: [{ type: FIELD, name: 'op', content: str('trait') }, sym('trait_form_marker')] },
				{ type: SEQ, members: [{ type: FIELD, name: 'op', content: str('fn') }, sym('other')] }
			]
		};
		const out = collectSlots(flatten(rule) as Rule, undefined, { kindEntries: [] });
		const marker = out.find((s) => s.name === 'trait_form_marker');
		expect(marker).toBeDefined();
		expect(marker!.values[0]!.multiplicity).toBe('optional');
	});
});

describe('collectSlots — union-slot routing diagnostics', () => {
	const mixed = (): Rule<'link'> =>
		({ type: CHOICE, id: 'rule:owner:mixed', members: [{ type: FIELD, name: 'name', content: sym('a') }, sym('b')] }) as Rule<'link'>;

	function routedCodes(rule: Rule<'link'>): string[] {
		const diagnostics = new AssembleDiagnosticsCollector();
		collectSlots(flatten(rule) as Rule, 'owner', { kindEntries: [] }, 'single', undefined, diagnostics);
		return diagnostics.assembleWarnings.all.map((warning) => warning.code).filter((code) => code.startsWith('union-slot-routed'));
	}

	it('reports a singular field-and-union route as union-slot-routed', () => {
		expect(routedCodes({ type: SEQ, members: [str('{'), mixed(), str('}')] })).toEqual(['union-slot-routed']);
	});

	it('reports a repeated field-and-union route as union-slot-routed-repeated', () => {
		expect(routedCodes({ type: SEQ, members: [str('{'), { type: REPEAT, content: mixed() }, str('}')] })).toEqual([
			'union-slot-routed-repeated'
		]);
	});
});
