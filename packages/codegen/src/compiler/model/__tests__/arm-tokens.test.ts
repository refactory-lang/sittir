import { describe, expect, it } from 'vitest';
import { NO_JOINS } from '@semmetree/model/join-seams';
import { linkPredicted, predictedRawGrammarOf, rawIdTablesOf, withFixtureLexicalRanks } from '../../../__tests__/helpers/linked.ts';
import { runTemplateEmitter } from '../../../emitters/templates.ts';
import { assemble, AssembleCtx, hydrateSlotRefs } from '../../assemble.ts';
import { normalizeGrammar } from '../../normalize.ts';
import { collectKindEntries } from '../kind-discriminant.ts';
import { stampConfigFacts, type AssembledNonterminal } from '../node-map.ts';

const sym = (name: string) => ({ type: 'SYMBOL', name });
const str = (value: string) => ({ type: 'STRING', value });
const field = (name: string, content: unknown) => ({ type: 'FIELD', name, content });
const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
const choice = (...members: unknown[]) => ({ type: 'CHOICE', members });
const pattern = (value: string) => ({ type: 'PATTERN', value });

const left = field('left', sym('name'));
const right = field('right', sym('name'));
const widerRight = field('right', choice(sym('name'), sym('thrown')));
const operator = (...texts: string[]) => field('operator', texts.length === 1 ? str(texts[0]!) : choice(...texts.map(str)));

function modelOf(holder: unknown) {
	const raw = predictedRawGrammarOf({
		root: seq(str('start'), sym('holder')),
		holder,
		name: pattern('[a-z]+'),
		number: pattern('[0-9]+'),
		thrown: seq(str('throw'), sym('number')),
		and: str('and'),
		or: str('or')
	});
	const normalized = normalizeGrammar(linkPredicted(raw, { generatedIdTables: withFixtureLexicalRanks(rawIdTablesOf(raw)) }));
	const nodeMap = assemble(AssembleCtx.from(normalized));
	hydrateSlotRefs(nodeMap, { inline: new Set(raw.inline) });
	stampConfigFacts(nodeMap.nodes.values());
	return { nodeMap, kindEntries: collectKindEntries(nodeMap, normalized.generatedIdTables) };
}

const failures = (holder: unknown): readonly string[] => (modelOf(holder).nodeMap.slotChoiceTextFailures?.get('holder') ?? []).map((failure) => failure.code);

function slotsOf(holder: unknown): Record<string, readonly string[]> {
	const node = modelOf(holder).nodeMap.nodes.get('holder') as unknown as { readonly slots: readonly AssembledNonterminal[] };
	return Object.fromEntries(
		node.slots.map((slot) => [
			slot.name,
			slot.values.map((value) => `${'value' in value ? value.value : (value.node as { readonly kind: string }).kind}${value.multiplicity === 'single' ? '' : '?'}`)
		])
	);
}

type Part = { readonly kind: string; readonly text?: string; readonly name?: string; readonly arms?: readonly { readonly test: string; readonly kinds?: readonly string[]; readonly body: readonly Part[] }[]; readonly fallback?: readonly Part[] };

function templateOf(holder: unknown): string {
	const { nodeMap, kindEntries } = modelOf(holder);
	const written = (parts: readonly Part[]): string =>
		parts
			.flatMap((part) => {
				if (part.kind === 'text') return [part.text!];
				if (part.kind === 'slot') return [`<${part.name}>`];
				if (part.kind !== 'if') return [];
				const arms = part.arms!.map((arm) => `${arm.test}${arm.kinds === undefined ? '' : `=${arm.kinds.join('/')}`}: ${written(arm.body)}`);
				return [`{${[...arms, ...(part.fallback === undefined ? [] : [`else: ${written(part.fallback)}`])].join(' | ')}}`];
			})
			.join(' ');
	return written(runTemplateEmitter({ grammar: 'synth', nodeMap, kindEntries, joins: NO_JOINS }).bodies.get('holder') as unknown as readonly Part[]);
}

describe('a field whose fixed token differs between arms that hold the same fields', () => {
	it('is a slot of every token while the arms are otherwise alike', () => {
		const alike = choice(seq(left, operator('*'), right), seq(left, operator('+'), right), seq(left, operator('??'), right));
		expect(slotsOf(alike)).toEqual({ left: ['name'], operator: ['*', '+', '??'], right: ['name'] });
		expect(templateOf(alike)).toBe('<left> <operator> <right>');
	});

	it.each([
		['one arm has a wider right side', widerRight, ['name', 'thrown']],
		['one arm has another right side', field('right', sym('number')), ['name', 'number']]
	])('stays the slot when %s', (_, other, kinds) => {
		const holder = choice(seq(left, operator('*'), right), seq(left, operator('+'), right), seq(left, operator('??'), other));
		expect(slotsOf(holder)).toEqual({ left: ['name'], operator: ['*', '+', '??'], right: kinds });
		expect(templateOf(holder)).toBe('<left> <operator> <right>');
		expect(failures(holder)).toEqual([]);
	});

	it('stays the slot when one arm already holds several of the tokens', () => {
		const holder = choice(seq(left, operator('*', '+'), right), seq(left, operator('??'), widerRight));
		expect(slotsOf(holder)).toEqual({ left: ['name'], operator: ['*', '+', '??'], right: ['name', 'thrown'] });
		expect(templateOf(holder)).toBe('<left> <operator> <right>');
	});

	it('stays the slot when one arm holds a kind in it', () => {
		const holder = choice(seq(left, operator('*'), right), seq(left, field('operator', sym('number')), widerRight));
		expect(slotsOf(holder)).toEqual({ left: ['name'], operator: ['*', 'number'], right: ['name', 'thrown'] });
	});

	it('stays the slot when the tokens are rules of their own', () => {
		const holder = choice(seq(left, field('operator', sym('and')), right), seq(left, field('operator', sym('or')), widerRight));
		expect(slotsOf(holder)).toEqual({ left: ['name'], operator: ['and', 'or'], right: ['name', 'thrown'] });
		expect(templateOf(holder)).toBe('<left> <operator> <right>');
	});

	it('stays the slot when the differing arms are inside a choice of an arm', () => {
		const holder = choice(seq(left, choice(seq(operator('*'), right), seq(operator('+'), field('right', sym('number'))))), seq(left, operator('??'), widerRight));
		expect(slotsOf(holder)).toMatchObject({ operator: ['*', '+', '??'] });
	});
});

describe('a fielded fixed token that every arm holding it writes alike', () => {
	it('stays text of the template', () => {
		const holder = choice(seq(left, operator('*'), right), seq(left, operator('*'), widerRight));
		expect(slotsOf(holder)).toEqual({ left: ['name'], right: ['name', 'thrown'] });
		expect(templateOf(holder)).toBe('<left> * <right>');
	});

	it('is written for the arm that holds it when the kinds tell the arms apart', () => {
		const holder = choice(seq(left, operator('*'), right), seq(left, field('right', sym('number'))));
		expect(failures(holder)).toEqual([]);
		expect(templateOf(holder)).toContain('*');
	});

	it('is refused when nothing tells the arm that holds it apart', () => {
		expect(failures(choice(seq(left, operator('*'), right), seq(left, widerRight)))).toEqual(['slot-choice-text-lost']);
	});

	it('is written beside a bare literal, which the absent slot tells apart', () => {
		const holder = seq(str('yield'), choice(seq(field('keyword', str('return')), sym('name')), str('break')));
		expect(failures(holder)).toEqual([]);
		expect(templateOf(holder)).toContain('else: break');
		expect(templateOf(holder)).toContain('return');
	});
});

describe('a fixed token that differs between arms of different lengths', () => {
	it('is written for its arm when the kinds tell the arms apart', () => {
		const holder = choice(seq(left, operator('*'), right), seq(left, operator('??'), field('right', sym('number')), str(';')));
		expect(failures(holder)).toEqual([]);
		expect(templateOf(holder)).toBe('<left> {right=name: * | right=number: ??} <right> {right=number: ;}');
	});

	it('is refused when they do not', () => {
		const holder = choice(seq(left, operator('*'), right), seq(left, operator('??'), widerRight, str(';')));
		expect(failures(holder)).toEqual(['slot-choice-text-lost']);
	});
});
