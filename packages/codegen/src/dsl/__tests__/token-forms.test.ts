import { describe, it, expect } from 'vitest';
import { canonicalRuleText, classifyTokenChoice, distributeLeafEnum, distributeTokenForms, factorSharedOptional } from '../transform/token-forms.ts';
import type { RuntimeRule } from '@semmetree/model/runtime-shapes';
import { emptyChoicesOf } from '../../compiler/diagnostics/empty-choice.ts';

const S = (value: string) => ({ type: 'STRING', value }) as unknown as RuntimeRule;
const P = (value: string) => ({ type: 'PATTERN', value }) as unknown as RuntimeRule;
const BLANK = { type: 'BLANK' } as unknown as RuntimeRule;
const seq = (...members: RuntimeRule[]) => ({ type: 'SEQ', members }) as unknown as RuntimeRule;
const choice = (...members: RuntimeRule[]) => ({ type: 'CHOICE', members }) as unknown as RuntimeRule;
const token = (content: RuntimeRule) => ({ type: 'TOKEN', content }) as unknown as RuntimeRule;
const immediate = (content: RuntimeRule) => ({ type: 'IMMEDIATE_TOKEN', content }) as unknown as RuntimeRule;
const prec = (value: number, content: RuntimeRule) => ({ type: 'PREC', value, content }) as unknown as RuntimeRule;
const repeat1 = (content: RuntimeRule) => ({ type: 'REPEAT1', content }) as unknown as RuntimeRule;
const optionalRule = (content: RuntimeRule) => ({ type: 'OPTIONAL', content }) as unknown as RuntimeRule;
const fieldOf = (name: string, content: RuntimeRule) => ({ type: 'FIELD', name, content }) as unknown as RuntimeRule;
const shape = (r: RuntimeRule): unknown => JSON.parse(JSON.stringify(r));

describe('canonicalRuleText', () => {
	it('reads a rule whose annotations are undefined as one with none', () => {
		const bare = seq(S('a'), S('b'));
		expect(canonicalRuleText({ ...bare, annotations: undefined } as unknown as RuntimeRule)).toBe(canonicalRuleText(bare));
	});
	it('reads a rule whose only annotation records erased empty choices as one with none', () => {
		const bare = seq(S('a'), S('b'));
		expect(canonicalRuleText({ ...bare, annotations: { emptyChoices: ['members.1'] } } as unknown as RuntimeRule)).toBe(canonicalRuleText(bare));
	});
	it('splits a token whose arm has undefined annotations into its forms', () => {
		const arms = (distributeTokenForms(token(choice({ ...seq(S('a'), S('b')), annotations: undefined } as unknown as RuntimeRule, seq(S('c'), S('d')))), 'source') as unknown as { members: unknown[] }).members;
		expect(arms).toHaveLength(2);
	});
});

describe('classifyTokenChoice', () => {
	it('a choice with a blank arm is presence', () => {
		expect(classifyTokenChoice(choice(seq(S('e'), P('\\d+')), BLANK))).toBe('presence');
	});
	it('a choice of string literals is spelling', () => {
		expect(classifyTokenChoice(choice(S('0x'), S('0X')))).toBe('spelling');
	});
	it('two or more non-blank arms with a non-literal among them are forms', () => {
		expect(classifyTokenChoice(choice(seq(S('0x'), P('[0-9a-f]+')), P('\\d+')))).toBe('forms');
	});
});

describe('distributeTokenForms', () => {
	it.each([
		['as the content of the token', (forms: RuntimeRule) => forms],
		['as the content of an optional in the token', (forms: RuntimeRule) => optionalRule(forms)]
	])('carries the record of a forms choice it splits %s on the choice of forms it builds', (_label, around) => {
		const forms = { ...choice(S('x'), seq(S('y'), S('z'))), annotations: { emptyChoices: ['members.2'] } } as unknown as RuntimeRule;
		const split = distributeTokenForms(token(seq(S('['), around(forms), S(']'))), 'text');
		expect(emptyChoicesOf({ text: split }).map(({ path }) => path)).toEqual(['']);
	});
	it('leaves a rule alone when its body is not a token', () => {
		const rule = seq(S('a'), choice(P('x'), P('y')));
		expect(distributeTokenForms(rule, 'demo')).toBe(rule);
	});
	it('leaves a token alone when it holds only spelling and presence choices', () => {
		const rule = token(seq(choice(S('0x'), S('0X')), P('[0-9]+'), choice(S('n'), BLANK)));
		expect(distributeTokenForms(rule, 'demo')).toBe(rule);
	});
	it('hoists a top-level form alternation, one token per arm', () => {
		const hex = seq(choice(S('0x'), S('0X')), P('[0-9a-f]+'));
		const point = seq(P('\\d+'), S('.'), P('\\d+'));
		const digits = P('\\d+');
		const rule = token(choice(hex, choice(point, digits)));
		expect(shape(distributeTokenForms(rule, 'number'))).toEqual(shape(choice(token(hex), token(point), token(digits))));
	});
	it('distributes the enclosing seq over an alternation at an inner position and keeps the wrapper kind', () => {
		const rule = immediate(seq(S('\\'), choice(P('u[0-9a-f]{4}'), P('x[0-9a-f]{2}'))));
		expect(shape(distributeTokenForms(rule, 'escape'))).toEqual(
			shape(choice(immediate(seq(S('\\'), P('u[0-9a-f]{4}'))), immediate(seq(S('\\'), P('x[0-9a-f]{2}')))))
		);
	});
	it('a form alternation under a presence choice hoists with the blank as an arm', () => {
		const rule = token(seq(S("'"), choice(choice(seq(S('\\'), P('.')), P("[^']")), BLANK), S("'")));
		expect(shape(distributeTokenForms(rule, 'char'))).toEqual(
			shape(
				choice(
					token(seq(S("'"), seq(S('\\'), P('.')), S("'"))),
					token(seq(S("'"), P("[^']"), S("'"))),
					token(seq(S("'"), S("'")))
				)
			)
		);
	});
	it('an OPTIONAL wrapping a form alternation hoists exactly as the choice-with-blank spelling does', () => {
		const forms = choice(seq(S('\\'), P('[a-z]')), P("[^']"));
		const viaChoice = distributeTokenForms(token(seq(S("'"), choice(forms, BLANK), S("'"))), 'c');
		const viaOptional = distributeTokenForms(token(seq(S("'"), { type: 'OPTIONAL', content: forms } as unknown as RuntimeRule, S("'"))), 'c');
		expect(shape(viaOptional)).toEqual(shape(viaChoice));
	});
	it('leaves a form alternation an authored field holds unsplit, whether its optional is a choice with a blank or an OPTIONAL', () => {
		const forms = choice(seq(S('\\'), P('[a-z]')), P("[^']"));
		const sites = { fielded: [[0, 1]], variants: [] };
		for (const optional of [choice(forms, BLANK), optionalRule(forms)]) {
			const rule = token(seq(S("'"), optional, S("'")));
			expect(distributeTokenForms(rule, 'c', sites)).toBe(rule);
		}
	});
	it('flattens an arm that is itself a form alternation into the parent, one token per form', () => {
		const point = seq(P('\\d+'), S('.'));
		const dec = choice(point, P('\\d+'));
		const out = distributeTokenForms(token(choice(P('[a-z]+'), dec)), 'demo') as unknown as { members: RuntimeRule[] };
		expect(out.members.map(shape)).toEqual([token(P('[a-z]+')), token(point), token(P('\\d+'))].map(shape));
	});
	it('keeps a nested choice of spellings as one arm', () => {
		const out = distributeTokenForms(token(choice(P('[a-z]+'), choice(S('x'), S('y')))), 'demo') as unknown as {
			members: RuntimeRule[];
		};
		expect(out.members).toHaveLength(2);
	});
	it('keeps the prec stack around the distributed choice', () => {
		const rule = prec(3, token(choice(P('a+'), seq(S('b'), P('c+')))));
		const out = distributeTokenForms(rule, 'demo') as unknown as { type: string; value: number; content: { type: string } };
		expect(out.type).toBe('PREC');
		expect(out.value).toBe(3);
		expect(out.content.type).toBe('CHOICE');
	});
	it('leaves a choice under a repeat alone: the token is a run of its arms, not one of them', () => {
		const rule = token(repeat1(choice(seq(S('\\'), P('.')), P('[^/\\\\]'))));
		expect(distributeTokenForms(rule, 'pattern')).toBe(rule);
		const armed = { fielded: [], variants: [[0], [1]] };
		expect(() => distributeTokenForms(token(repeat1(seq(P('[a-z]'), choice(S('_'), BLANK)))), 'word', armed)).toThrow(/no unfielded presence choice/);
	});
	it('throws when an arm would match the empty string', () => {
		expect(() => distributeTokenForms(token(choice(P('a*'), seq(S('b'), P('c')))), 'demo')).toThrow(
			/token forms: arm 0 of 'demo' matches the empty string/
		);
	});
	it('throws when two arms are identical', () => {
		const arm = seq(S('0x'), P('[0-9a-f]+'));
		expect(() => distributeTokenForms(token(choice(arm, seq(S('0x'), P('[0-9a-f]+')))), 'demo')).toThrow(
			/token forms: arms 0 and 1 of 'demo' are identical/
		);
	});
});

describe('distributeTokenForms: an arm the lexer never produces', () => {
	const digits = P('[0-9](_?[0-9])*');
	const decimal = seq(P('[1-9]'), P('[0-9]*'));
	const armsOf = (rule: RuntimeRule): unknown[] => (shape(rule) as { members: { content: unknown }[] }).members.map((arm) => arm.content);

	it('mints no arm for a fixed text an earlier arm also matches, since the lexer takes the earlier one', () => {
		const out = distributeTokenForms(token(seq(choice(digits, S('0'), decimal), S('i'))), 'imaginary');
		expect(armsOf(out)).toEqual([shape(seq(digits, S('i'))), shape(seq(decimal, S('i')))]);
	});
	it('keeps a fixed text that comes before the arm that also matches it', () => {
		const out = distributeTokenForms(token(choice(seq(S('0'), S('i')), seq(digits, S('i')))), 'imaginary');
		expect(armsOf(out)).toHaveLength(2);
	});
	it('keeps a fixed text that is one string, which the lexer prefers to a pattern of the same length', () => {
		const out = distributeTokenForms(token(choice(digits, S('0'))), 'int');
		expect(armsOf(out)).toEqual([shape(digits), shape(S('0'))]);
	});
	it('keeps a fixed text with the higher lexical precedence', () => {
		const out = distributeTokenForms(token(choice(seq(digits, S('i')), prec(1, seq(S('0'), S('i'))))), 'imaginary');
		expect(armsOf(out)).toHaveLength(2);
	});
	it('keeps a fixed text the other arm reaches only through a precedence below its root', () => {
		const out = distributeTokenForms(token(choice(seq(prec(1, digits), S('i')), seq(S('0'), S('i')))), 'imaginary');
		expect(armsOf(out)).toHaveLength(2);
	});
	it('leaves the token whole when one arm is all the lexer produces', () => {
		const rule = token(seq(choice(digits, S('0')), S('i')));
		expect(distributeTokenForms(rule, 'imaginary')).toBe(rule);
	});
});

describe('distributeTokenForms: authored variants on the arms of a token with no form alternation', () => {
	const prefix = choice(S('0x'), S('0X'));
	const digits = repeat1(P('_?[0-9a-f]+'));
	const armed = { fielded: [], variants: [[0], [1]] };

	it('splits its one presence choice, the live arm first and the blank arm last', () => {
		const out = distributeTokenForms(token(seq(prefix, digits, choice(P('[Ll]'), BLANK))), 'hex', armed);
		expect(shape(out)).toEqual(shape(choice(token(seq(prefix, digits, P('[Ll]'))), token(seq(prefix, digits)))));
	});
	it('splits an OPTIONAL exactly as the choice-with-blank spelling', () => {
		const viaChoice = distributeTokenForms(token(seq(prefix, digits, choice(P('[Ll]'), BLANK))), 'hex', armed);
		const viaOptional = distributeTokenForms(token(seq(prefix, digits, optionalRule(P('[Ll]')))), 'hex', armed);
		expect(shape(viaOptional)).toEqual(shape(viaChoice));
	});
	it('keeps a spelling choice under the presence choice as one live arm', () => {
		const out = distributeTokenForms(token(seq(digits, choice(choice(S('L'), S('l')), BLANK))), 'hex', armed);
		expect(shape(out)).toEqual(shape(choice(token(seq(digits, choice(S('L'), S('l')))), token(seq(digits)))));
	});
	it('leaves the token alone when no authored variant names one of its arms', () => {
		const rule = token(seq(prefix, digits, choice(P('[Ll]'), BLANK)));
		expect(distributeTokenForms(rule, 'hex', { fielded: [], variants: [[]] })).toBe(rule);
		expect(distributeTokenForms(rule, 'hex', { fielded: [], variants: [[0, 1]] })).toBe(rule);
	});
	it('splits a form alternation as before, whatever variants name its arms', () => {
		const rule = token(choice(seq(prefix, P('[0-9a-f]+')), seq(P('[0-9]+'), choice(P('[Ll]'), BLANK))));
		expect(shape(distributeTokenForms(rule, 'number', armed))).toEqual(shape(distributeTokenForms(rule, 'number')));
	});
	it('does not count a presence choice a field holds', () => {
		const sign = fieldOf('sign', choice(S('-'), BLANK));
		const out = distributeTokenForms(token(seq(sign, digits, choice(P('[Ll]'), BLANK))), 'hex', armed);
		expect(shape(out)).toEqual(shape(choice(token(seq(sign, digits, P('[Ll]'))), token(seq(sign, digits)))));
	});
	it('reads the authored field sites of a token whose arms variants name as sites in those arms, whether its choice has a blank or is an OPTIONAL', () => {
		const sites = { fielded: [[0, 0, 1], [1, 0, 1]], variants: [[0], [1]] };
		const viaChoice = distributeTokenForms(token(seq(seq(S('['), choice(S('!'), BLANK)), P('[a-z]+'), S(']'))), 'tag', sites);
		const viaOptional = distributeTokenForms(token(seq(seq(S('['), optionalRule(S('!'))), P('[a-z]+'), S(']'))), 'tag', sites);
		expect(shape(viaChoice)).toEqual(shape(choice(token(seq(seq(S('['), S('!')), P('[a-z]+'), S(']'))), token(seq(seq(S('[')), P('[a-z]+'), S(']'))))));
		expect(shape(viaOptional)).toEqual(shape(viaChoice));
	});
	it('throws, naming the token, when it has no unfielded presence choice', () => {
		expect(() => distributeTokenForms(token(seq(prefix, digits)), 'hex', armed)).toThrow(
			"token forms: authored variants name the arms of 'hex', which has no form alternation to split and no unfielded presence choice"
		);
	});
	it('throws, naming the token and each candidate, when it has several', () => {
		const rule = token(seq(choice(S('-'), BLANK), digits, choice(P('[Ll]'), BLANK)));
		expect(() => distributeTokenForms(rule, 'hex', armed)).toThrow(
			"token forms: authored variants name the arms of 'hex', which has no form alternation to split and 2 unfielded presence choices, at 0, 2 in its token body"
		);
	});
});

describe('factorSharedOptional', () => {
	const optional = (content: RuntimeRule) => choice(content, BLANK);

	it('factors a choice whose every member is optional into one optional choice', () => {
		const rule = choice(optional(P('[Ll]')), optional(P('[jJ]')));
		expect(shape(factorSharedOptional(rule))).toEqual(shape(optional(choice(P('[Ll]'), P('[jJ]')))));
	});
	it('is idempotent', () => {
		const once = factorSharedOptional(token(seq(P('[0-9]+'), choice(optional(P('[Ll]')), optional(P('[jJ]'))))));
		expect(factorSharedOptional(once)).toBe(once);
	});
	it('recurses into a choice nested in a choice, innermost first', () => {
		const rule = choice(choice(optional(S('a')), optional(S('b'))), optional(S('c')));
		expect(shape(factorSharedOptional(rule))).toEqual(shape(optional(choice(choice(S('a'), S('b')), S('c')))));
	});
	it('leaves a mixed choice alone when one member is not optional', () => {
		const rule = choice(optional(S('a')), S('b'));
		expect(factorSharedOptional(rule)).toBe(rule);
	});
	it('leaves a single optional alone', () => {
		const rule = optional(S('a'));
		expect(factorSharedOptional(rule)).toBe(rule);
	});
	it('gives the token-form hoist disjoint arms with the blank case as its own arm', () => {
		const digits = P('[0-9]+');
		const rule = token(seq(digits, choice(optional(P('[Ll]')), optional(P('[jJ]')))));
		const out = distributeTokenForms(factorSharedOptional(rule), 'integer') as unknown as { members: RuntimeRule[] };
		expect(out.members.map(shape)).toEqual([token(seq(digits, P('[Ll]'))), token(seq(digits, P('[jJ]'))), token(seq(digits))].map(shape));
	});
});

describe('distributeLeafEnum', () => {
	it('turns a token over a spelling choice into a choice of tokens', () => {
		const out = distributeLeafEnum(immediate(choice(S('?'), S('!'))));
		expect(shape(out)).toEqual(shape(choice(immediate(S('?')), immediate(S('!')))));
	});
	it('keeps a precedence wrapper around the choice, as the token-forms hoist does', () => {
		const out = distributeLeafEnum(prec(2, token(choice(S('a'), S('b')))));
		expect(shape(out)).toEqual(shape(prec(2, choice(token(S('a')), token(S('b'))))));
	});
	it('leaves a token over forms, and a spelling choice inside a larger token, as written', () => {
		const forms = token(choice(seq(S('0x'), P('[0-9a-f]+')), P('\\d+')));
		const nested = token(seq(choice(S('a'), S('b')), P('x')));
		expect(distributeLeafEnum(forms)).toBe(forms);
		expect(distributeLeafEnum(nested)).toBe(nested);
	});
});
