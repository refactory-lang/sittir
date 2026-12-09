import { describe, expect, it } from 'vitest';
import { placementRecords } from '../diagnostics/placement.ts';
import type { RawGrammar } from '../types.ts';

const sym = (name: string) => ({ type: 'SYMBOL', name });
const str = (value: string) => ({ type: 'STRING', value });
const pattern = (value: string) => ({ type: 'PATTERN', value });
const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
const choice = (...members: unknown[]) => ({ type: 'CHOICE', members });
const field = (name: string, content: unknown) => ({ type: 'FIELD', name, content });
const alias = (content: unknown, value: string) => ({ type: 'ALIAS', content, named: true, value });
const token = (content: unknown) => ({ type: 'TOKEN', content });
const immediate = (content: unknown) => ({ type: 'IMMEDIATE_TOKEN', content });
const placed = <T extends object>(node: T) => ({ ...node, annotations: { placement: { ownerKind: 'owner', entry: "narrow 'owner' at 'x:'", supertype: '_s' } } });

type Fixture = Pick<RawGrammar, 'name' | 'rules' | 'extras' | 'inline'>;
const grammar = (rules: Record<string, unknown>, lists: { extras?: unknown[]; inline?: string[] } = {}): Fixture =>
	({ name: 'g', rules, extras: lists.extras ?? [], inline: lists.inline ?? [] }) as unknown as Fixture;
const refusals = (raw: Fixture) => placementRecords(raw).map((record) => [record.code, record.ownerKind, record.message]);

describe('placementRecords: a placed string', () => {
	const tied = (p: unknown) =>
		grammar({
			source_file: choice(sym('owner'), sym('other')),
			owner: seq(str('!'), field('x', placed(alias(str('a'), 'letter')))),
			other: seq(str('?'), choice(sym('_s'), sym('p'))),
			p,
			_s: choice(alias(str('a'), 'letter'), sym('b')),
			b: str('b')
		});

	it('is refused when a pattern under two immediate wrappers can tie it, since tree-sitter breaks that tie by token order', () => {
		expect(refusals(tied(immediate(immediate(pattern('a')))))).toEqual([
			[
				'narrow-invalid',
				'owner',
				"narrow 'owner' at 'x:': the placed 'a' can tie a pattern token under two token.immediate wrappers, which token order would decide, through the supertype '_s'"
			]
		]);
	});

	it('reads token.immediate in the evaluated form, a token marked immediate', () => {
		const evaluatedImmediate = (content: unknown) => ({ type: 'TOKEN', immediate: true, content });
		expect(refusals(tied(evaluatedImmediate(evaluatedImmediate(pattern('a')))))).toHaveLength(1);
		expect(refusals(tied(evaluatedImmediate(pattern('a'))))).toEqual([]);
		expect(refusals(tied(evaluatedImmediate(str('a'))))).toEqual([
			['narrow-invalid', 'owner', "narrow 'owner' at 'x:': the placed 'a' can tie token.immediate(\"a\"), which token order would decide, through the supertype '_s'"]
		]);
	});

	it('is refused when a token wraps the same string', () => {
		expect(refusals(tied(token(str('a'))))).toEqual([
			['narrow-invalid', 'owner', "narrow 'owner' at 'x:': the placed 'a' can tie token(\"a\"), which token order would decide, through the supertype '_s'"]
		]);
	});

	it('is placed when no token can tie it', () => {
		expect(refusals(tied(immediate(pattern('a'))))).toEqual([]);
		expect(refusals(tied(token(str('c'))))).toEqual([]);
	});
});

describe('placementRecords: a placed alias', () => {
	const counted = (rules: Record<string, unknown> = {}, lists: { extras?: unknown[]; inline?: string[] } = {}) =>
		grammar(
			{
				source_file: choice(sym('owner'), sym('remaining'), sym('o1'), sym('o2')),
				owner: seq(str('!'), field('x', placed(alias(sym('w'), 'A'))), str(';')),
				remaining: seq(str('?'), sym('_s'), str(';')),
				o1: seq(str('@'), alias(sym('w'), 'B'), str(';')),
				o2: seq(str('#'), alias(sym('w'), 'B'), str(';')),
				_s: choice(alias(sym('w'), 'A'), sym('b')),
				w: pattern('x'),
				b: str('b'),
				...rules
			},
			lists
		);

	it('is refused when its symbol never appears unaliased and is aliased other ways, since placing it can change the default alias', () => {
		expect(refusals(counted())).toEqual([
			[
				'narrow-invalid',
				'owner',
				"narrow 'owner' at 'x:': the placed alias of 'w' as 'A' can change the default alias tree-sitter gives 'w' (aliased also as 'B', never unaliased), through the supertype '_s'"
			]
		]);
	});

	it('reads an occurrence under an alias through the wrappers between them as aliased, since tree-sitter carries the alias to the step', () => {
		const wrapped = (value: string) => alias(field('f', sym('w')), value);
		expect(refusals(counted({ o1: seq(str('@'), wrapped('B'), str(';')), o2: seq(str('#'), wrapped('B'), str(';')) }))).toHaveLength(1);
	});

	it('reads an occurrence inside a repetition under an alias as unaliased, since tree-sitter makes the repetition a production of its own and the alias names it', () => {
		const repeated = (body: unknown) => ({ o1: seq(str('@'), body, str(';')), o2: seq(str('#'), body, str(';')) });
		expect(refusals(counted(repeated(alias({ type: 'REPEAT1', content: sym('w') }, 'B'))))).toEqual([]);
		expect(refusals(counted(repeated(alias({ type: 'REPEAT', content: sym('w') }, 'B'))))).toEqual([]);
		expect(refusals(counted(repeated({ type: 'REPEAT1', content: alias(sym('w'), 'B') })))).toHaveLength(1);
	});

	it('tells a named alias from an anonymous one of the same name', () => {
		const anonymous = { ...alias(sym('w'), 'A'), named: false };
		expect(refusals(counted({ o1: seq(str('@'), anonymous, str(';')), o2: seq(str('#'), anonymous, str(';')) }))).toEqual([
			[
				'narrow-invalid',
				'owner',
				"narrow 'owner' at 'x:': the placed alias of 'w' as 'A' can change the default alias tree-sitter gives 'w' (aliased also as anonymous 'A', never unaliased), through the supertype '_s'"
			]
		]);
	});

	it('counts only rules reachable from the start rule or the extras', () => {
		expect(refusals(counted({ unused: seq(str('%'), sym('w')) }))).toHaveLength(1);
	});

	it('is placed when its symbol appears unaliased, or every alias of it is the same, or it is inline', () => {
		expect(refusals(counted({ o2: seq(str('#'), sym('w'), str(';')) }))).toEqual([]);
		expect(refusals(counted({}, { extras: [sym('w')] }))).toEqual([]);
		expect(refusals(counted({ o1: seq(str('@'), alias(sym('w'), 'A'), str(';')), o2: seq(str('#'), alias(sym('w'), 'A'), str(';')) }))).toEqual([]);
		expect(refusals(counted({}, { inline: ['w'] }))).toEqual([]);
	});

	it('judges an alias of a string by the string, and does not count a string inside a token', () => {
		const strings = (other: unknown) =>
			grammar({
				source_file: choice(sym('owner'), sym('other')),
				owner: seq(str('!'), field('x', placed(alias(str('u8'), 'identifier')))),
				other: seq(str('?'), other)
			});
		expect(refusals(strings(alias(str('u8'), 'primitive_type')))).toHaveLength(1);
		expect(refusals(strings(seq(alias(str('u8'), 'primitive_type'), token(seq(str('u8'), str('x'))))))).toHaveLength(1);
		expect(refusals(strings(str('u8')))).toEqual([]);
	});
});
