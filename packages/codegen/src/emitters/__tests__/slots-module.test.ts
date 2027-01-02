import type { LanguageSlots } from '@semmetree/types';
import { describe, expect, it } from 'vitest';
import { stripTypes } from '../../__tests__/helpers/strip-types.ts';
import type { QuerySlotInput } from '../inputs/utils.ts';
import { slotsModule } from '../slots-module.ts';

const [PAIR, TWIN, SIGN, BARE] = [3, 4, 5, 6];
const pair: readonly QuerySlotInput[] = [
	{ accessor: 'key', slot: 0, storageKey: '_key' },
	{ accessor: 'value', slot: 2, storageKey: '_value_field', blank: true }
];
const sign: readonly QuerySlotInput[] = [
	{ accessor: 'negated', slot: 0, storageKey: '_negated', keyword: '!', keywordKind: 9 },
	{ accessor: 'key', slot: 1, storageKey: '_key', spellings: { and: '&&', '&': '&&', or: '||' } }
];

const loaded = async (rows: Parameters<typeof slotsModule>[0]): Promise<LanguageSlots> => (await import(`data:text/javascript,${encodeURIComponent(stripTypes(slotsModule(rows, [])))}`)) as LanguageSlots;

describe('the functions that answer for the slots of a kind', () => {
	const functions = loaded([[PAIR, pair], [TWIN, pair], [SIGN, sign]]);

	it('hand the slots over in their order until the visitor returns false', async () => {
		const { visitSlots } = await functions;
		const seen: unknown[][] = [];
		expect(visitSlots(TWIN, (...slot) => seen.push(slot) > 0)).toBe(true);
		expect(seen).toEqual([['key', '_key', 0, false], ['value', '_value_field', 2, true]]);
		expect(visitSlots(PAIR, (...slot) => seen.push(slot) === 0)).toBe(false);
		expect(seen).toHaveLength(3);
		expect(visitSlots(BARE, () => false)).toBe(true);
	});

	it('give the number of a slot, and what the slot of a number is', async () => {
		const { slotNamed, slotKey, slotKeyword, slotKeywordKind, slotHasBlank } = await functions;
		expect([slotNamed(PAIR, 'value'), slotNamed(PAIR, '_value_field'), slotNamed(BARE, 'value')]).toEqual([2, undefined, undefined]);
		expect([slotKey(PAIR, 2), slotKey(PAIR, 1), slotKey(BARE, 0)]).toEqual(['_value_field', undefined, undefined]);
		expect([slotKeyword(SIGN, 0), slotKeywordKind(SIGN, 0), slotKeyword(SIGN, 1), slotKeywordKind(PAIR, 0)]).toEqual(['!', 9, undefined, undefined]);
		expect([slotHasBlank(PAIR, 2), slotHasBlank(PAIR, 0), slotHasBlank(SIGN, 0)]).toEqual([true, false, false]);
	});

	it('read another spelling as the member its accessor reads, and any other text as it is', async () => {
		const { slotMember } = await functions;
		expect(['and', '&', 'or', 'toString'].map((text) => slotMember(SIGN, 1, text))).toEqual(['&&', '&&', '||', 'toString']);
		expect([slotMember(SIGN, 0, 'and'), slotMember(PAIR, 0, 'and')]).toEqual(['and', 'and']);
	});

	it('know the accessors of every kind', async () => {
		const { isSlotName, slotNames } = await functions;
		expect([isSlotName('negated'), isSlotName('_key')]).toEqual([true, false]);
		expect(slotNames()).toEqual(['key', 'value', 'negated']);
	});

	it('name a kind beside its id, and write a copy that has no name by its id alone', () => {
		const entries = [{ id: PAIR, kind: 'pair', member: 'Pair' }, { id: TWIN, kind: '_pair_copy', member: 'PairCopy', nameless: true as const }];
		const text = slotsModule([[PAIR, pair], [TWIN, pair]], entries);
		expect(text).toContain(`case ${PAIR} /* Pair */:\n    case ${TWIN}:`);
		expect(text).not.toContain('PairCopy');
	});

	it('answer for a language without slots', async () => {
		const { visitSlots, slotMember, isSlotName, slotNames } = await loaded([]);
		expect([visitSlots(PAIR, () => false), slotMember(PAIR, 0, 'and'), isSlotName('key'), slotNames()]).toEqual([true, 'and', false, []]);
	});
});
