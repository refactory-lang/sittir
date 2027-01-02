import { withGeneratedIdTablesNode } from '../../__tests__/helpers/node-map-fixtures.ts';
import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { describe, it, expect } from 'vitest';
import { AssembledLexedPattern, AssembledPattern } from '../../compiler/model/node-map.ts';
import { CHOICE, FIELD, OPTIONAL, PATTERN, SEQ, STRING } from '@semmetree/model/rule-types'; // @rule-type-consts
import { flatten } from '../../compiler/flatten.ts';
import { collidesWithEarlier, interiorTextForm, numberSlotsSpellValue, textFormsCollide } from '../interior.ts';
import { assertUnambiguous, interiorEntryPattern, interiorOf, kindNumberShape, numberSlotsOf, type InteriorEntry } from '../../compiler/model/interior.ts';

describe('interiorEntryPattern', () => {
	it('escapes literals and names slots, flags and enums', () => {
		expect(interiorEntryPattern({ lit: '$' })).toBe('\\$');
		expect(interiorEntryPattern({ flag: 'b', text: 'b' })).toBe('(?<b>b)?');
		expect(interiorEntryPattern({ enum: 'suffix', values: ['u8', 'u16'], optional: true })).toBe('(?<suffix>u16|u8)?');
		expect(interiorEntryPattern({ slot: 'content', pattern: '[a-z]+' })).toBe('(?<content>[a-z]+)');
	});

	it('makes an optional pattern slot an optional group', () => {
		expect(interiorEntryPattern({ slot: 'fraction', pattern: '\\d+', optional: true })).toBe('(?<fraction>[0-9]+)?');
	});

	it("captures only its slot: the groups of the slot's own pattern capture nothing", () => {
		expect(interiorEntryPattern({ slot: 'content', pattern: '\\d(_?\\d)*' })).toBe('(?<content>[0-9](?:_?[0-9])*)');
		expect(interiorEntryPattern({ slot: 'content', pattern: '(?<inner>a)[(]\\(' })).toBe('(?<content>(?:a)[(]\\()');
	});
});

describe('assertUnambiguous', () => {
	const slot = (pattern: string): InteriorEntry => ({ slot: 'content', pattern });

	it('leaves a slot beside an optional literal to the regex: slots match left to right, greedy', () => {
		expect(() => assertUnambiguous('char_literal', [{ flag: 'b', text: 'b' }, { lit: "'" }, slot('[a-z]'), { lit: "'" }])).not.toThrow();
		expect(() => assertUnambiguous('word', [{ flag: 'b', text: 'b' }, slot('[a-z]+')])).not.toThrow();
		expect(() =>
			assertUnambiguous('num', [slot('[a-z0-9]+'), { enum: 'suffix', values: ['f32'], optional: true }])
		).not.toThrow();
	});

	it('names the kind and both members when an optional literal and the literal after it share a prefix', () => {
		expect(() => assertUnambiguous('word', [{ flag: 'b', text: 'b' }, { lit: 'br' }, slot('[a-z]+')])).toThrow(
			/'word' is ambiguous — b \("b"\) and "br" \("br"\) are not distinguishable at their first differing character/
		);
	});

	it('accepts an optional literal whose text differs from the next literal at its first character', () => {
		expect(() => assertUnambiguous('word', [{ flag: 'b', text: 'b' }, { lit: 'r' }, slot('[a-z]+')])).not.toThrow();
	});
});

describe('interiorOf', () => {
	const lexed = (rule: object, kindEntries: readonly GeneratedKindEntry[]): AssembledLexedPattern => {
		const flat = { ...(flatten(rule as never) as object), lexed: true } as never;
		return new AssembledLexedPattern('shape', flat, flat, { kindEntries });
	};

	it('fails closed, naming the kind, when a lexed kind is not a sequence', () => {
		expect(() => withGeneratedIdTablesNode((kindEntries) => lexed({ type: CHOICE, members: [{ type: STRING, value: 'a' }, { type: STRING, value: 'b' }] }, kindEntries))).toThrow(/'shape' is a lexed kind but its render rule is a CHOICE/);
	});

	it('takes the parts of an optional group together or not at all', () => {
		const field = (name: string, content: object) => ({ type: FIELD, name, content });
		const oneOf = (...values: string[]) => ({ type: CHOICE, members: values.map((value) => ({ type: STRING, value })) });
		const node = withGeneratedIdTablesNode((kindEntries) => lexed({
			type: SEQ,
			members: [
				field('integer', { type: PATTERN, value: '[0-9]+' }),
				{ type: OPTIONAL, content: { type: SEQ, members: [
					field('marker', oneOf('e', 'E')),
					{ type: OPTIONAL, content: field('sign', oneOf('-', '+')) },
					field('exponent', { type: PATTERN, value: '[0-9]+' })
				] } }
			]
		}, kindEntries));
		const whole = new RegExp(interiorOf(node)!.regex, 'su');
		expect(['1', '1e5', '1E+5'].filter((text) => whole.test(text))).toEqual(['1', '1e5', '1E+5']);
		expect(['1e', '1e+', '1+', '1+5', '15'].filter((text) => whole.test(text))).toEqual(['15']);
	});

	it('fails closed, naming the kind and the member, when a member is neither template text nor a slot', () => {
		expect(() => withGeneratedIdTablesNode((kindEntries) => lexed({
			type: SEQ,
			members: [
				{ type: STRING, value: '#' },
				{ type: FIELD, name: 'content', content: { type: PATTERN, value: '[a-z]+' } },
				{ type: PATTERN, value: '[0-9]' }
			]
		}, kindEntries))).toThrow(/'shape' is a lexed kind but member of type PATTERN is neither template text nor a slot/);
	});
});

describe('text forms of a path', () => {
	const plain = { fixed: "'\0'", pattern: "[^'\\\\]" };
	const escape = { fixed: "'\\\0'", pattern: 'a|b|f|n|r|t|v' };
	const octal = { fixed: "'\\\0'", pattern: '[0-7]{3}' };

	it('collide when a value of both is spelled with different fixed text', () => {
		expect(textFormsCollide(plain, escape)).toBe(true);
	});

	it('do not collide when the fixed text is the same or no value is shared', () => {
		expect(textFormsCollide(escape, { ...escape })).toBe(false);
		expect(textFormsCollide(plain, octal)).toBe(false);
	});

	it('collide when a pattern cannot be decided', () => {
		expect(textFormsCollide(plain, { ...escape, pattern: '(?=a)a' })).toBe(true);
	});

	it('mark only the later of two forms on one slot', () => {
		const forms = [{ name: 'content', form: plain }, { name: 'content', form: octal }, { name: 'content', form: escape }];
		expect(forms.map((_, at) => collidesWithEarlier(forms, at))).toEqual([false, false, true]);
	});

	it('leave forms on another slot and arms with no form alone', () => {
		const forms = [{ name: 'content', form: plain }, undefined, { name: 'other', form: escape }];
		expect(forms.map((_, at) => collidesWithEarlier(forms, at))).toEqual([false, false, false]);
	});

	it('read a kind with one slot between fixed text, and refuse one with two slots', () => {
		const lexed = (members: readonly object[], kindEntries: readonly GeneratedKindEntry[]): AssembledLexedPattern => {
			const flat = { ...(flatten({ type: SEQ, members } as never) as object), lexed: true } as never;
			return new AssembledLexedPattern('shape', flat, flat, { kindEntries });
		};
		const slot = (name: string, value: string) => ({ type: FIELD, name, content: { type: PATTERN, value } });
		const quote = { type: STRING, value: "'" };
		const one = withGeneratedIdTablesNode((kindEntries) => lexed([quote, slot('content', '[a-z]'), quote], kindEntries));
		expect(interiorTextForm(one, 'content')).toEqual({ fixed: "'\0'", pattern: '[a-z]' });
		const two = withGeneratedIdTablesNode((kindEntries) => lexed([slot('content', '[a-z]'), quote, slot('rest', '[0-9]')], kindEntries));
		expect(interiorTextForm(two, 'content')).toBeUndefined();
	});
});

describe('the slots that spell a lexed number', () => {
	const lexed = (members: readonly object[], kindEntries: readonly GeneratedKindEntry[]): AssembledLexedPattern => {
		const flat = { ...(flatten({ type: SEQ, members } as never) as object), lexed: true } as never;
		return new AssembledLexedPattern('shape', flat, flat, { kindEntries });
	};
	const slot = (name: string, value: string) => ({ type: FIELD, name, content: { type: PATTERN, value } });
	const prefix = { type: FIELD, name: 'prefix', content: { type: CHOICE, members: [{ type: STRING, value: '0b' }, { type: STRING, value: '0B' }] } };

	it('takes a base prefix in its own slot together with the digits after it', () => {
		const node = withGeneratedIdTablesNode((kindEntries) => lexed([prefix, slot('content', '[01]+')], kindEntries));
		expect(numberSlotsOf(node, true).map((held) => held.name)).toEqual(['prefix', 'content']);
		expect(numberSlotsSpellValue(node, true)).toBe(true);
	});

	it('takes the digits after a fixed base prefix, with a suffix in a slot of its own', () => {
		const suffix = { type: FIELD, name: 'suffix', content: { type: OPTIONAL, content: { type: CHOICE, members: [{ type: STRING, value: 'l' }, { type: STRING, value: 'L' }] } } };
		const node = withGeneratedIdTablesNode((kindEntries) => lexed([{ type: STRING, value: '0' }, slot('content', '_*[0-7]+(_+[0-7]+)*'), suffix], kindEntries));
		expect(numberSlotsOf(node, true).map((held) => held.name)).toEqual(['content']);
		expect(numberSlotsSpellValue(node, true)).toBe(true);
	});

	it('spells a value from a hexadecimal float, with or without a suffix in a slot of its own', () => {
		const spelled = '0[xX][0-9a-f]+(\\.[0-9a-f]*)?[pP][+-]?[0-9]+';
		const suffix = { type: FIELD, name: 'suffix', content: { type: OPTIONAL, content: { type: CHOICE, members: [{ type: STRING, value: 'f' }, { type: STRING, value: 'd' }] } } };
		const node = withGeneratedIdTablesNode((kindEntries) => lexed([slot('content', spelled), suffix], kindEntries));
		expect(numberSlotsOf(node, true).map((held) => held.name)).toEqual(['content']);
		expect(numberSlotsSpellValue(node, true)).toBe(true);
		const leaf = withGeneratedIdTablesNode((kindEntries) => new AssembledPattern('shape', { type: PATTERN, value: spelled }, { kindEntries }));
		expect(numberSlotsOf(leaf, false)).toEqual([]);
		expect(numberSlotsSpellValue(leaf, false)).toBe(true);
	});

	it('spells a value from digits before a closing marker', () => {
		const node = withGeneratedIdTablesNode((kindEntries) => lexed([slot('content', '[0-9]+'), { type: STRING, value: 'i' }], kindEntries));
		expect(numberSlotsSpellValue(node, false)).toBe(true);
	});

	it('spells a value from decimal parts before a closing marker, which a bare number does not spell', () => {
		const node = withGeneratedIdTablesNode((kindEntries) =>
			lexed([slot('integer', '[0-9]+'), { type: STRING, value: '.' }, slot('fraction', '[0-9]+'), { type: STRING, value: 'i' }], kindEntries)
		);
		expect(numberSlotsOf(node, true).map((held) => held.name)).toEqual(['integer', 'fraction']);
		expect(numberSlotsSpellValue(node, true)).toBe(true);
		expect(kindNumberShape(node.kind, node)).toBeUndefined();
	});

	it('spells no value from the digits before a point, with the rest in an unnamed slot', () => {
		const node = withGeneratedIdTablesNode((kindEntries) => lexed([slot('content', '[0-9]+'), { type: STRING, value: '.' }, slot('content2', '[0-9]*')], kindEntries));
		expect(numberSlotsSpellValue(node, true)).toBe(false);
	});

	it('spells no value from the digits after a fixed point', () => {
		const node = withGeneratedIdTablesNode((kindEntries) => lexed([{ type: STRING, value: '.' }, slot('content', '[0-9]+')], kindEntries));
		expect(numberSlotsSpellValue(node, false)).toBe(false);
	});
});
