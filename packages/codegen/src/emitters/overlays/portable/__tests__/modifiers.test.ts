import { describe, expect, it } from 'vitest';
import type { PortableCondition } from '@semmetree/model/portable-read-table';
import type { SlotSubject } from '@semmetree/types';
import type { SlotRoute } from '../../../../bindings/index.ts';
import { modifierPlansOf } from '../modifiers.ts';

const SLOTS = {
	'fn.mods': { slots: { 100: 0 } },
	'mods.modifier': { slots: { 101: 1 } },
	'method.static': { slots: { 102: 2 } },
	'method.name': { slots: { 103: 0 } },
	'list.items': { slots: { 104: 1 } },
	'item.marker': { slots: { 105: 2 } },
	'mods.async': { slots: { 106: 0 } }
} as const satisfies Readonly<Record<string, SlotSubject>>;
const BY_KEY: Readonly<Record<string, SlotSubject>> = SLOTS;
const KEYWORDS: Readonly<Record<string, string>> = { 'method.static': 'static', 'item.marker': 'marker' };
const TYPES: Readonly<Record<string, readonly number[]>> = { computed_name: [41], extern_modifier: [52], _name: [41, 42], rest: [61] };

const plans = (slots: readonly SlotRoute[], tests: readonly (readonly [string, readonly PortableCondition[], boolean])[] = []) =>
	modifierPlansOf({
		kind: 'k',
		slots,
		claimModifiers: tests.map(([flag, test, placed]) => ({ modifier: flag, test, placed })),
		subjectOf: (owner, slot) => BY_KEY[`${owner}.${slot}`],
		presenceOf: (owner, slot) => KEYWORDS[`${owner}.${slot}`],
		typesOf: (kind) => TYPES[kind] ?? []
	});

describe('modifierPlansOf', () => {
	it('steps into the wrapper a modifier keyword sits in, and compares the keyword among the slot\'s others', () => {
		const async: SlotRoute = { route: 'presence', name: 'async', via: [], token: 'async', modifier: true, path: [{ owner: 'fn', slot: 'mods' }, { owner: 'mods', slot: 'modifier' }] };
		expect(plans([async])).toEqual(
			new Map([['async', { op: 'child', ...SLOTS['fn.mods'], of: { op: 'eq', text: 'async', ...SLOTS['mods.modifier'] } }]])
		);
	});

	it('tests presence when the modifier\'s slot holds only its keyword', () => {
		const flagSlot: SlotRoute = { route: 'presence', name: 'static', via: [], token: 'static', modifier: true, path: [{ owner: 'method', slot: 'static' }] };
		expect(plans([flagSlot]).get('static')).toEqual({ op: 'present', ...SLOTS['method.static'] });
	});

	it('tests a captured node by its kind, expanded by membership', () => {
		const computed: SlotRoute = { route: 'kind', name: 'computed', kind: '_name', modifier: true, path: [{ owner: 'method', slot: 'name' }] };
		expect(plans([computed]).get('computed')).toEqual({ op: 'is', types: [41, 42], ...SLOTS['method.name'] });
	});

	it('steps to the place of a list that the route names, counting every item as the read does', () => {
		const marked: SlotRoute = { route: 'presence', name: 'marked', via: [], token: 'marker', modifier: true, path: [{ owner: 'list', slot: 'items', anchor: 'first' }, { owner: 'item', slot: 'marker' }] };
		expect(plans([marked]).get('marked')).toEqual({ op: 'child', ...SLOTS['list.items'], at: 0, of: { op: 'present', ...SLOTS['item.marker'] } });
	});

	it('tests a list\'s trailing separator by its delimiter stamp, and by two items when one item always writes it', () => {
		const trailing: SlotRoute = { route: 'delimiter', name: 'trailingComma', delimiter: 2, modifier: true, path: undefined };
		expect(plans([trailing]).get('trailingComma')).toEqual({ op: 'delimiter', delimiter: 2 });
		const counted: SlotRoute = { ...trailing, items: { owner: 'list', slot: 'items' } };
		expect(plans([counted]).get('trailingComma')).toEqual({ op: 'and', of: [{ op: 'delimiter', delimiter: 2 }, { op: 'count', min: 2, ...SLOTS['list.items'] }] });
	});

	it('tests one item of a kind the list writes alone without its separator as a trailing separator, beside two items or more', () => {
		const lone: SlotRoute = { route: 'delimiter', name: 'trailingComma', delimiter: 2, modifier: true, path: undefined, items: { owner: 'list', slot: 'items' }, singleElementNoTrailingKinds: ['rest'] };
		expect(plans([lone]).get('trailingComma')).toEqual({
			op: 'and',
			of: [
				{ op: 'delimiter', delimiter: 2 },
				{ op: 'or', of: [{ op: 'count', min: 2, ...SLOTS['list.items'] }, { op: 'is', types: [61], ...SLOTS['list.items'] }] }
			]
		});
	});

	it("tests a child list's trailing separator by its delimiter stamp at the path to it, so the modifier is unset where the list is absent", () => {
		const trailing: SlotRoute = { route: 'delimiter', name: 'trailingComma', delimiter: 2, modifier: true, path: [{ owner: 'fn', slot: 'mods' }] };
		expect(plans([trailing]).get('trailingComma')).toEqual({ op: 'child', ...SLOTS['fn.mods'], of: { op: 'delimiter', delimiter: 2 } });
		const counted: SlotRoute = { ...trailing, items: { owner: 'list', slot: 'items' } };
		expect(plans([counted]).get('trailingComma')).toEqual({
			op: 'child',
			...SLOTS['fn.mods'],
			of: { op: 'and', of: [{ op: 'delimiter', delimiter: 2 }, { op: 'count', min: 2, ...SLOTS['list.items'] }] }
		});
	});

	it('holds always for a modifier the kind\'s own form spells', () => {
		const generator: SlotRoute = { route: 'presence', name: 'generator', via: [], token: '*', modifier: true, spelled: true, path: undefined };
		expect(plans([generator]).get('generator')).toEqual({ op: 'and', of: [] });
		const exclusive: SlotRoute = { route: 'kind', name: 'exclusive', kind: 'mutable_specifier', modifier: true, spelled: true, path: undefined };
		expect(plans([exclusive]).get('exclusive')).toEqual({ op: 'and', of: [] });
	});

	it('refuses a modifier whose route reaches no slot and that its kind does not spell', () => {
		const lost: SlotRoute = { route: 'presence', name: 'lost', via: [], token: '*', modifier: true, path: undefined };
		expect(() => plans([lost])).toThrow(/k's modifier lost: its route reaches no slot/);
	});

	it('lists a modifier declared twice once when both routes lower alike, and or-s them otherwise', () => {
		const a: SlotRoute = { route: 'slot', name: 'static', slot: { name: 'static' } as never, modifier: true, path: [{ owner: 'method', slot: 'static' }] };
		const b: SlotRoute = { route: 'presence', name: 'static', via: [], token: 'static', modifier: true, path: [{ owner: 'method', slot: 'static' }] };
		expect(plans([a, b]).get('static')).toEqual({ op: 'present', ...SLOTS['method.static'] });
		const c: SlotRoute = { route: 'kind', name: 'static', kind: 'computed_name', modifier: true, path: [{ owner: 'method', slot: 'name' }] };
		expect(plans([a, c]).get('static')).toEqual({ op: 'or', of: [{ op: 'present', ...SLOTS['method.static'] }, { op: 'is', types: [41], ...SLOTS['method.name'] }] });
	});

	it('leaves data slots out', () => {
		const name: SlotRoute = { route: 'slot', name: 'name', slot: { name: 'name' } as never, path: [{ owner: 'method', slot: 'name' }] };
		expect(plans([name]).size).toBe(0);
	});

	it('marks a claim modifier that depends on the node\'s context, lowers a node-local one, and refuses one comparing its own text undecided', () => {
		const local: PortableCondition = { up: 0, via: [SLOTS['fn.mods']], plan: { op: 'present', ...SLOTS['mods.async'] } };
		expect(plans([], [['static', [local], false]]).get('static')).toEqual({ op: 'child', ...SLOTS['fn.mods'], of: { op: 'present', ...SLOTS['mods.async'] } });
		expect(plans([], [['static', [local], true]]).get('static')).toBeNull();
		expect(plans([], [['static', [{ ...local, up: 1 }], false]]).get('static')).toBeNull();
		expect(() => plans([], [['static', [{ up: 0, via: [], plan: { op: 'eq', text: 'x', self: true } }], false]])).toThrow(/k's modifier static: .*own text/);
	});
});
