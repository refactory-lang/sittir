import { describe, expect, it } from 'vitest';
import { grammarPackage } from '../../grammars.ts';
import { evaluatePackage } from '../evaluate-package.ts';
import { unaliasWordDisplays, wordDisplaysOf } from '../rule-transforms.ts';

type Shape = Record<string, unknown>;

const sym = (name: string): Shape => ({ type: 'SYMBOL', name });
const str = (value: string): Shape => ({ type: 'STRING', value });
const blank: Shape = { type: 'BLANK' };
const choice = (...members: Shape[]): Shape => ({ type: 'CHOICE', members });
const alias = (value: string, content: Shape): Shape => ({ type: 'ALIAS', named: true, value, content });

const unalias = (rule: Shape, rules: Record<string, Shape> = { rule }) => {
	const displays = wordDisplaysOf(rules as never, { word: 'identifier' });
	return unaliasWordDisplays(rule as never, { word: 'identifier', displays }) as unknown as Shape;
};

describe('unaliasWordDisplays', () => {
	it('returns a choice of blanks unchanged when no display is in the grammar', () => {
		const rule = choice(blank, blank);
		expect(unalias(rule)).toBe(rule);
	});

	it('leaves a choice of blanks beside an untouched display-free arm alone', () => {
		const rule = { type: 'SEQ', members: [choice(blank, blank), sym('identifier')] };
		expect(unalias(rule)).toEqual(rule);
	});

	it('leaves a choice of blanks alone when a display sits elsewhere in the rule', () => {
		const rule = { type: 'SEQ', members: [choice(blank, blank), alias('property_name', sym('identifier'))] };
		expect(unalias(rule)).toEqual({ type: 'SEQ', members: [choice(blank, blank), sym('identifier')] });
	});

	it('rewrites a display over the word to the word', () => {
		expect(unalias(alias('property_name', sym('identifier')))).toEqual(sym('identifier'));
	});

	it('rewrites a display over other content to an alias of that content to the word', () => {
		const rule = alias('property_name', str('get'));
		expect(unalias(rule, { rule, other: alias('property_name', sym('identifier')) })).toEqual(alias('identifier', str('get')));
	});

	it('drops the arms a choice holds twice once its display arms are rewritten', () => {
		const rule = choice(sym('identifier'), alias('property_name', sym('identifier')));
		expect(unalias(rule)).toEqual(sym('identifier'));
	});

	it('splices a rewritten choice arm into the choice it is an arm of', () => {
		const rule = choice(sym('pair'), alias('property_name', choice(sym('identifier'), sym('_kw'))));
		expect(unalias(rule)).toEqual(choice(sym('pair'), sym('identifier'), alias('identifier', sym('_kw'))));
	});

	it('drops an arm the spliced choice holds twice', () => {
		const rule = choice(sym('identifier'), alias('property_name', choice(sym('identifier'), sym('_kw'))));
		expect(unalias(rule)).toEqual(choice(sym('identifier'), alias('identifier', sym('_kw'))));
	});

	it('keeps the reserved wrapper around a keyword arm it rewrites', () => {
		const wrapped = (content: Shape): Shape => ({ type: 'RESERVED', context_name: 'properties', content });
		const rule = wrapped(alias('property_name', str('type')));
		expect(unalias(rule, { rule, other: alias('property_name', sym('identifier')) })).toEqual(wrapped(alias('identifier', str('type'))));
	});

	it('rewrites a display over a choice that is its only site to the word and the rest', () => {
		const rule = alias('shorthand_name', choice(sym('identifier'), sym('_reserved_identifier')));
		expect(unalias(rule)).toEqual(choice(sym('identifier'), alias('identifier', sym('_reserved_identifier'))));
	});

	it('is idempotent', () => {
		const rule = choice(sym('identifier'), alias('property_name', sym('identifier')), alias('property_name', str('get')));
		const once = unalias(rule);
		expect(unalias(once, { rule: once })).toEqual(once);
	});
});

describe('unaliased typescript base', () => {
	it('mints no arm kind for the object choices', async () => {
		const { rules } = await evaluatePackage(grammarPackage('typescript'));
		expect(Object.keys(rules).filter((name) => name === 'object_arm' || name === 'object_pattern_arm')).toEqual([]);
	}, 120_000);
});
