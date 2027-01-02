import { asciiJson, GENERATED_HEADER } from '../util/generated-source.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import type { QuerySlotInput, UtilsEmitInput } from './inputs/utils.ts';
import { answerByName, answering, isOneOf, KIND, kindFunctionLines, kindIdLiteral, type KindFunction, type KindSource } from './kind-functions.ts';

interface SlotSource extends KindSource {
	readonly slots: readonly QuerySlotInput[];
}

const SLOT = ['slot', 'number'] as const;

const bySlot = (slots: readonly QuerySlotInput[], valueOf: (slot: QuerySlotInput) => string | undefined): string | undefined =>
	answerByName(SLOT[0], slots.flatMap((slot) => {
		const value = valueOf(slot);
		return value === undefined ? [] : [[slot.slot, value] as const];
	}), 'undefined');

const quoted = (text: string | undefined): string | undefined => (text === undefined ? undefined : asciiJson(text));

const visited = ({ accessor, storageKey, slot, blank }: QuerySlotInput): string => `visit(${asciiJson(accessor)}, ${asciiJson(storageKey)}, ${slot}, ${blank === true})`;

function memberAnswer(slots: readonly QuerySlotInput[]): string | undefined {
	const arms = slots.flatMap(({ slot, spellings }) => (spellings === undefined ? [] : [`if (slot === ${slot}) { ${answerByName('text', Object.entries(spellings).map(([text, member]) => [text, asciiJson(member)]), 'text')} }`]));
	return arms.length === 0 ? undefined : `${arms.join(' ')} return text;`;
}

const SLOT_FUNCTIONS: readonly KindFunction<SlotSource>[] = [
	{ name: 'visitSlots', params: [KIND, ['visit', '(accessor: string, key: string, slot: number, blank: boolean) => boolean']], returns: 'boolean', answer: ({ slots }) => answering(slots.map(visited).join(' && ')), otherwise: 'true' },
	{ name: 'slotNamed', params: [KIND, ['accessor', 'string']], returns: 'number | undefined', answer: ({ slots }) => answerByName('accessor', slots.map(({ accessor, slot }) => [accessor, String(slot)]), 'undefined'), otherwise: 'undefined' },
	{ name: 'slotKey', params: [KIND, SLOT], returns: 'string | undefined', answer: ({ slots }) => bySlot(slots, ({ storageKey }) => quoted(storageKey)), otherwise: 'undefined' },
	{ name: 'slotKeyword', params: [KIND, SLOT], returns: 'string | undefined', answer: ({ slots }) => bySlot(slots, ({ keyword }) => quoted(keyword)), otherwise: 'undefined' },
	{ name: 'slotKeywordKind', params: [KIND, SLOT], returns: 'number | undefined', answer: ({ slots }) => bySlot(slots, ({ keywordKind }) => (keywordKind === undefined ? undefined : String(keywordKind))), otherwise: 'undefined' },
	{ name: 'slotHasBlank', params: [KIND, SLOT], returns: 'boolean', answer: ({ slots }) => { const blank = slots.filter((slot) => slot.blank === true); return blank.length === 0 ? undefined : answering(isOneOf(SLOT[0], blank.map(({ slot }) => slot))); }, otherwise: 'false' },
	{ name: 'slotMember', params: [KIND, SLOT, ['text', 'string']], returns: 'string', answer: ({ slots }) => memberAnswer(slots), otherwise: 'text' }
];

export function slotsModule(rows: UtilsEmitInput['querySlots'], kindEntries: readonly KindEnumEntry[]): string {
	const entries = new Map(kindEntries.map((entry) => [entry.id, entry]));
	const kinds = rows.map(([kindId, slots]): SlotSource => {
		const entry = entries.get(kindId);
		return { kind: entry === undefined ? String(kindId) : kindIdLiteral(entry), slots };
	});
	const names = [...new Set(rows.flatMap(([, slots]) => slots.map(({ accessor }) => accessor)))];
	return [
		GENERATED_HEADER,
		'',
		...SLOT_FUNCTIONS.flatMap((fn) => kindFunctionLines(fn, kinds)),
		`export function isSlotName(${names.length === 0 ? '_' : ''}name: string): boolean {`,
		`  return ${names.length === 0 ? 'false' : isOneOf('name', names)};`,
		'}',
		'',
		'export function slotNames(): readonly string[] {',
		`  return ${asciiJson(names)};`,
		'}',
		''
	].join('\n');
}
