import { describe, it, expect } from 'vitest';
import { isTerminalRootRule, precedenceEntryOf, terminalContentOf, hiddenChoiceClass, mapListElements, separatedListBodyInfo, separatorOf, rulesEqual, throughEnrichedField, transparentReach } from '../rule-patterns.ts';
import { childFields } from '../bind.ts';
import { predictedSymbolSourceOf } from '../symbol-table.ts';

const symbols = predictedSymbolSourceOf({
	rules: { source: { type: 'SYMBOL', name: '_semicolon' } } as never,
	externals: [{ type: 'SYMBOL', name: '_semicolon' }],
	inline: [],
	supertypes: [],
	extras: [],
	word: null
});

describe('rulesEqual does not crash comparing mixed-phase repeat separators', () => {
	it('returns false (not a throw) for an object-shaped separator vs a plain string', () => {
		const linkPhase = {
			type: 'repeat',
			content: { type: 'symbol', name: 'item' },
			separator: { value: { type: 'string', value: ',' } }
		};
		const evaluatePhase = {
			type: 'repeat',
			content: { type: 'symbol', name: 'item' },
			separator: ','
		};
		expect(() => rulesEqual(linkPhase as never, evaluatePhase as never)).not.toThrow();
		expect(rulesEqual(linkPhase as never, evaluatePhase as never)).toBe(false);
	});
});

describe('separatorOf preserves a choice-shaped separator', () => {
	it('a choice of nonterminal symbols is content, not a separator', () => {
		const seq = {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{ type: 'SYMBOL', name: 'group' },
						{ type: 'SYMBOL', name: 'character' }
					]
				},
				{ type: 'CHOICE', members: [{ type: 'SYMBOL', name: 'quantifier' }, { type: 'BLANK' }] }
			]
		};
		expect(separatorOf(seq, symbols)).toBeNull();
	});

	it('returns the full CHOICE rule, not just its first string arm', () => {
		const seq = {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{ type: 'STRING', value: ',' },
						{ type: 'STRING', value: ';' }
					]
				},
				{ type: 'SYMBOL', name: 'item' }
			]
		};
		const result = separatorOf(seq, symbols);
		expect(result).not.toBeNull();
		expect(result!.separator).toEqual({
			type: 'CHOICE',
			members: [
				{ type: 'STRING', value: ',' },
				{ type: 'STRING', value: ';' }
			]
		});
	});

	it('still returns a bare STRING separator for the plain-literal case (unchanged)', () => {
		const seq = {
			type: 'SEQ',
			members: [
				{ type: 'STRING', value: ',' },
				{ type: 'SYMBOL', name: 'item' }
			]
		};
		const result = separatorOf(seq, symbols);
		expect(result!.separator).toEqual({ type: 'STRING', value: ',' });
	});

	it('preserves trailing when the separator comes second', () => {
		const seq = {
			type: 'SEQ',
			members: [
				{ type: 'SYMBOL', name: 'item' },
				{ type: 'STRING', value: ',' }
			]
		};
		const result = separatorOf(seq, symbols);
		expect(result!.trailing).toBe(true);
		expect(result!.separator).toEqual({ type: 'STRING', value: ',' });
	});

	it('preserves a mixed literal/non-literal choice in full (tree-sitter-typescript sepBy1 shape)', () => {
		// e.g. `sepBy1(choice(',', $._semicolon), X)` — the separator position is
		// a choice of a literal and an external symbol. The FULL choice,
		// including the non-string arm, must survive the detector unnarrowed.
		const seq = {
			type: 'SEQ',
			members: [
				{
					type: 'CHOICE',
					members: [
						{ type: 'STRING', value: ',' },
						{ type: 'SYMBOL', name: '_semicolon' }
					]
				},
				{ type: 'SYMBOL', name: 'item' }
			]
		};
		const result = separatorOf(seq, symbols);
		expect(result!.separator).toEqual({
			type: 'CHOICE',
			members: [
				{ type: 'STRING', value: ',' },
				{ type: 'SYMBOL', name: '_semicolon' }
			]
		});
	});
});

describe('rulesEqual handles previously-unhandled rule shapes (no false-negative on identical nodes)', () => {
	it('BLANK equals BLANK', () => {
		expect(rulesEqual({ type: 'BLANK' } as never, { type: 'BLANK' } as never)).toBe(true);
	});

	it('TOKEN / IMMEDIATE_TOKEN compare by content (and are not equal across the two token types)', () => {
		const a = { type: 'TOKEN', content: { type: 'STRING', value: 'x' } };
		const b = { type: 'TOKEN', content: { type: 'STRING', value: 'x' } };
		const c = { type: 'TOKEN', content: { type: 'STRING', value: 'y' } };
		const imm = { type: 'IMMEDIATE_TOKEN', content: { type: 'STRING', value: 'x' } };
		expect(rulesEqual(a as never, b as never)).toBe(true);
		expect(rulesEqual(a as never, c as never)).toBe(false);
		// Different type tag (TOKEN vs IMMEDIATE_TOKEN) is never equal even with same content.
		expect(rulesEqual(a as never, imm as never)).toBe(false);
	});

	it('PREC family compares BOTH value and content', () => {
		const p1 = { type: 'PREC', value: 5, content: { type: 'STRING', value: 'x' } };
		const p2 = { type: 'PREC', value: 5, content: { type: 'STRING', value: 'x' } };
		const pDiffValue = { type: 'PREC', value: 6, content: { type: 'STRING', value: 'x' } };
		const pDiffContent = { type: 'PREC', value: 5, content: { type: 'STRING', value: 'y' } };
		expect(rulesEqual(p1 as never, p2 as never)).toBe(true);
		expect(rulesEqual(p1 as never, pDiffValue as never)).toBe(false);
		expect(rulesEqual(p1 as never, pDiffContent as never)).toBe(false);
		// PREC_LEFT / PREC_RIGHT / PREC_DYNAMIC each carry value + content too.
		const left1 = { type: 'PREC_LEFT', value: 1, content: { type: 'SYMBOL', name: 'e' } };
		const left2 = { type: 'PREC_LEFT', value: 1, content: { type: 'SYMBOL', name: 'e' } };
		expect(rulesEqual(left1 as never, left2 as never)).toBe(true);
	});

	it('ALIAS compares content, value (target name), and named', () => {
		const base = { type: 'ALIAS', content: { type: 'SYMBOL', name: '_x' }, value: 'y', named: true };
		const same = { type: 'ALIAS', content: { type: 'SYMBOL', name: '_x' }, value: 'y', named: true };
		const diffValue = { type: 'ALIAS', content: { type: 'SYMBOL', name: '_x' }, value: 'z', named: true };
		const diffNamed = { type: 'ALIAS', content: { type: 'SYMBOL', name: '_x' }, value: 'y', named: false };
		const diffContent = { type: 'ALIAS', content: { type: 'SYMBOL', name: '_w' }, value: 'y', named: true };
		expect(rulesEqual(base as never, same as never)).toBe(true);
		expect(rulesEqual(base as never, diffValue as never)).toBe(false);
		expect(rulesEqual(base as never, diffNamed as never)).toBe(false);
		expect(rulesEqual(base as never, diffContent as never)).toBe(false);
	});
});

describe('a separated list whose first element carries a required separator', () => {
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const str = (value: string) => ({ type: 'STRING', value });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const optional = (content: unknown) => ({ type: 'CHOICE', members: [content, { type: 'BLANK' }] });
	const suffix = seq(seq(sym('item'), str(',')), { type: 'REPEAT', content: seq(sym('item'), str(',')) }, optional(sym('item')));
	const choice = seq(sym('item'), {
		type: 'CHOICE',
		members: [str(','), seq({ type: 'REPEAT1', content: seq(str(','), sym('item')) }, optional(str(',')))]
	});
	const field = (rule: unknown) => ({ type: 'FIELD', name: 'item', content: rule });

	it.each([
		['the suffix spelling', suffix],
		['the choice spelling', choice]
	])('reads %s as the terminated form', (_name, body) => {
		const info = separatedListBodyInfo(body as never, symbols);
		expect(info).toMatchObject({ form: 'terminated', flankCarrying: true, elementName: 'item', element: sym('item'), separatorRule: str(',') });
		expect(info!.flatMembers).toBe((body as { members: unknown[] }).members);
	});

	it('rewrites every element of the suffix spelling and nothing else', () => {
		expect(mapListElements(suffix as never, symbols, field as never)).toEqual(
			seq(seq(field(sym('item')), str(',')), { type: 'REPEAT', content: seq(field(sym('item')), str(',')) }, optional(field(sym('item'))))
		);
	});

	it('rewrites every element of the choice spelling and nothing else', () => {
		expect(mapListElements(choice as never, symbols, field as never)).toEqual(
			seq(field(sym('item')), {
				type: 'CHOICE',
				members: [str(','), seq({ type: 'REPEAT1', content: seq(str(','), field(sym('item'))) }, optional(str(',')))]
			})
		);
	});

	it('still reads a list whose elements are partly fielded', () => {
		const partly = seq(seq(field(sym('item')), str(',')), { type: 'REPEAT', content: seq(sym('item'), str(',')) }, optional(sym('item')));
		expect(separatedListBodyInfo(partly as never, symbols)?.form).toBe('terminated');
	});

	it('is not the form when the first element has no separator of its own', () => {
		const tailForm = seq({ type: 'REPEAT', content: seq(sym('item'), str(',')) }, optional(sym('item')));
		expect(separatedListBodyInfo(tailForm as never, symbols)?.form).toBe('tail');
		expect(mapListElements(tailForm as never, symbols, field as never)).toBeNull();
	});

	it('is not the form when two positions share a field name but admit different rules', () => {
		const other = { type: 'FIELD', name: 'item', content: sym('other') };
		const mixed = seq(seq(other, str(',')), { type: 'REPEAT', content: seq(field(sym('item')), str(',')) }, optional(field(sym('item'))));
		expect(separatedListBodyInfo(mixed as never, symbols)).toBeNull();
		const hidden = seq(seq(sym('_item'), str(',')), { type: 'REPEAT', content: seq(sym('item'), str(',')) }, optional(sym('item')));
		expect(separatedListBodyInfo(hidden as never, symbols)).toBeNull();
	});

	it('is not the form when the suffix spelling demands a second element', () => {
		const twoOrMore = seq(seq(sym('item'), str(',')), { type: 'REPEAT1', content: seq(sym('item'), str(',')) }, optional(sym('item')));
		expect(separatedListBodyInfo(twoOrMore as never, symbols)?.form).not.toBe('terminated');
		expect(mapListElements(twoOrMore as never, symbols, field as never)).toBeNull();
	});

	it('is not the form when the separators differ', () => {
		const mixed = seq(seq(sym('item'), str(';')), { type: 'REPEAT', content: seq(sym('item'), str(',')) }, optional(sym('item')));
		expect(separatedListBodyInfo(mixed as never, symbols)).toBeNull();
	});
});

describe('separatedListBodyInfo: what a consumer builds the list from', () => {
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const str = (value: string) => ({ type: 'STRING', value });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const optional = (content: unknown) => ({ type: 'CHOICE', members: [content, { type: 'BLANK' }] });
	const run = { type: 'REPEAT', content: seq(str(','), sym('item')) };
	const read = (body: unknown) => separatedListBodyInfo(body as never, symbols);

	it('a head list names its repeat and has no flank when only the head stands beside it', () => {
		const info = read(seq(sym('item'), run))!;
		expect(info).toMatchObject({ form: 'head', repeat: run });
		expect(info.leading).toBeUndefined();
		expect(info.trailing).toBeUndefined();
		expect(info.carrier).toBeUndefined();
	});

	it.each([
		['an optional trailing separator', seq(sym('item'), run, optional(str(','))), { trailing: 'optional' }],
		['a bare leading separator', seq(str(','), sym('item'), run), { leading: 'mandatory' }],
		['an optional leading separator', seq(optional(str(',')), sym('item'), run), { leading: 'optional' }]
	])('a head list records %s', (_name, body, flanks) => {
		expect(read(body)).toMatchObject({ form: 'head', ...flanks });
	});

	it('a list written as a nested seq names that seq as its carrier', () => {
		const nested = seq(sym('item'), run);
		expect(read(seq(nested, optional(str(','))))).toMatchObject({ form: 'head', carrier: nested, repeat: run, trailing: 'optional' });
	});

	it('a tail list names its repeat and an optional trailing flank', () => {
		const suffix = { type: 'REPEAT', content: seq(sym('item'), str(',')) };
		expect(read(seq(suffix, optional(sym('item'))))).toMatchObject({ form: 'tail', repeat: suffix, trailing: 'optional' });
	});

	it.each([
		['the separator itself', optional({ type: 'CHOICE', members: [str(','), str(';')] }), 'optional'],
		['one arm of a choice separator', optional(str(',')), 'optional'],
		['a choice sharing an arm with a choice separator', optional({ type: 'CHOICE', members: [str(','), sym('_semicolon')] }), 'optional']
	])('a flank may be %s', (_name, flank, presence) => {
		const choiceRun = { type: 'REPEAT', content: seq({ type: 'CHOICE', members: [str(','), str(';')] }, sym('item')) };
		expect(read(seq(sym('item'), choiceRun, flank))).toMatchObject({ form: 'head', trailing: presence });
	});

	it('a token that is not the separator is no flank, even beside a choice separator', () => {
		const choiceRun = { type: 'REPEAT', content: seq({ type: 'CHOICE', members: [str(','), str(';')] }, sym('item')) };
		expect(read(seq(sym('item'), choiceRun, optional(str('.'))))).toBeNull();
		const headless = { type: 'REPEAT1', content: seq({ type: 'CHOICE', members: [str(','), str(';')] }, sym('item')) };
		expect(read(seq(headless, optional(str('.'))))).toBeNull();
	});

	it('a head element that is a different rule under the same field name is not the list element', () => {
		const field = (rule: unknown) => ({ type: 'FIELD', name: 'item', content: rule });
		const fieldedRun = { type: 'REPEAT', content: seq(str(','), field(sym('item'))) };
		expect(read(seq(field(sym('other')), fieldedRun))).toBeNull();
		expect(read(seq(sym('item'), fieldedRun))).toMatchObject({ form: 'head' });
	});
});

describe('separatedListBodyInfo: a list whose last position takes a kind of its own', () => {
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const str = (value: string) => ({ type: 'STRING', value });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const choice = (...members: unknown[]) => ({ type: 'CHOICE', members });
	const optional = (content: unknown) => choice(content, { type: 'BLANK' });
	const pairs = { type: 'REPEAT', content: seq(sym('pair'), str(',')) };
	const last = choice(sym('pair'), sym('rest'));
	const read = (body: unknown) => separatedListBodyInfo(body as never, symbols);

	it('reads a required last position that adds a kind, then an optional separator, as a tail list with that final position', () => {
		expect(read(seq(pairs, last, optional(str(','))))).toMatchObject({
			form: 'tail',
			repeat: pairs,
			element: sym('pair'),
			separatorRule: str(','),
			trailing: 'optional',
			final: last,
			finalKinds: ['rest']
		});
	});

	it('reads the same list with no separator after its last position', () => {
		const info = read(seq(pairs, last));
		expect(info).toMatchObject({ form: 'tail', final: last, finalKinds: ['rest'] });
		expect(info!.trailing).toBeUndefined();
	});

	it('reads a required last position that adds no kind as the last of the repeated elements', () => {
		const info = read(seq(pairs, sym('pair'), optional(str(','))));
		expect(info).toMatchObject({ form: 'tail', repeat: pairs, element: sym('pair'), separatorRule: str(','), trailing: 'optional', final: sym('pair') });
		expect(info!.finalKinds).toBeUndefined();
	});

	it('is no list when the last position does not take the repeated element, or another separator follows it', () => {
		expect(read(seq(pairs, sym('rest'), optional(str(','))))).toBeNull();
		expect(read(seq(pairs, choice(sym('other'), sym('rest')), optional(str(','))))).toBeNull();
		expect(read(seq(pairs, last, optional(str(';'))))).toBeNull();
	});

	it('is no list when the kind the last position adds is not a visible symbol', () => {
		expect(read(seq(pairs, choice(sym('pair'), sym('_rest')), optional(str(','))))).toBeNull();
		expect(read(seq(pairs, choice(sym('pair'), str('**')), optional(str(','))))).toBeNull();
	});
});

describe('separatedListBodyInfo: a terminated list beside a lone element written without its separator', () => {
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const str = (value: string) => ({ type: 'STRING', value });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const choice = (...members: unknown[]) => ({ type: 'CHOICE', members });
	const optional = (content: unknown) => choice(content, { type: 'BLANK' });
	const item = choice(sym('word'), sym('rest'));
	const terminated = seq(seq(item, str(',')), { type: 'REPEAT', content: seq(item, str(',')) }, optional(item));
	const read = (body: unknown) => separatedListBodyInfo(body as never, symbols);

	it('reads the choice as the terminated list, naming the lone kind that spells no separator', () => {
		expect(read(choice(terminated, sym('rest')))).toMatchObject({
			form: 'terminated',
			element: item,
			separatorRule: str(','),
			flatMembers: terminated.members,
			singleElementNoTrailingKinds: ['rest']
		});
	});

	it('reads the lone arm in either position', () => {
		expect(read(choice(sym('rest'), terminated))).toMatchObject({ form: 'terminated', singleElementNoTrailingKinds: ['rest'] });
	});

	it('is no list when the lone arm is not an element kind, or no arm is a terminated list', () => {
		expect(read(choice(terminated, sym('other')))).toBeNull();
		expect(read(choice(seq(item, { type: 'REPEAT', content: seq(str(','), item) }), sym('rest')))).toBeNull();
	});

	it('reads a terminated list on its own with no lone kind', () => {
		expect(read(terminated)!.singleElementNoTrailingKinds).toBeUndefined();
	});
});

describe('hiddenChoiceClass', () => {
	it('reads a precedence-wrapped arm by its core, so the DSL rule and the resolved rule get one class', () => {
		const sym = (name: string) => ({ type: 'SYMBOL', name });
		const wrapped = { type: 'CHOICE', members: [sym('definition'), { type: 'PREC_LEFT', value: 1, content: sym('group_arm') }] };
		const resolved = { type: 'CHOICE', members: [sym('definition'), sym('group_arm')] };
		const none = (): undefined => undefined;
		expect(hiddenChoiceClass(resolved, none, false)).toBe('supertype');
		expect(hiddenChoiceClass(wrapped, none, false)).toBe('supertype');
	});
});

describe('throughEnrichedField', () => {
	it('reads an enriched field through to its content', () => {
		const content = { type: 'SYMBOL', name: 'item' };
		expect(throughEnrichedField({ type: 'FIELD', name: 'item', content, annotations: { fieldSource: 'enriched' } })).toBe(content);
	});

	it('reads an authored field as itself', () => {
		const authored = { type: 'FIELD', name: 'item', content: { type: 'SYMBOL', name: 'item' } };
		expect(throughEnrichedField(authored)).toBe(authored);
	});

	it('reads a non-field rule as itself', () => {
		const rule = { type: 'SYMBOL', name: 'item' };
		expect(throughEnrichedField(rule)).toBe(rule);
	});
});

describe('transparentReach', () => {
	const rules = {
		print_statement_chevron: {
			type: 'SEQ',
			members: [
				{ type: 'STRING', value: 'print' },
				{ type: 'SYMBOL', name: '_chevron_part' },
				{ type: 'CHOICE', members: [{ type: 'ALIAS', named: true, value: 'print_chevron_arguments', content: { type: 'SYMBOL', name: '_print_chevron_arguments' } }, { type: 'STRING', value: ',' }] }
			]
		},
		_chevron_part: { type: 'SEQ', members: [{ type: 'STRING', value: '>>' }, { type: 'SYMBOL', name: 'expression' }] },
		_print_chevron_arguments: { type: 'SEQ', members: [{ type: 'STRING', value: ',' }, { type: 'SYMBOL', name: 'expression' }, { type: 'STRING', value: ';' }] },
		expression: { type: 'SYMBOL', name: 'identifier' }
	};

	it('reaches hidden rules a kind references directly, and not one a named alias makes a child of its own', () => {
		expect([...transparentReach(rules, 'print_statement_chevron', new Set())]).toEqual(['print_statement_chevron', '_chevron_part']);
	});

	it("enters a supertype's arm a named alias shows as a variant, since a query on the supertype matches that node itself", () => {
		const kinds = {
			_kind: { type: 'CHOICE', members: [{ type: 'ALIAS', named: true, value: 'entry', content: { type: 'SYMBOL', name: '_entry' } }, { type: 'SYMBOL', name: 'other' }] },
			_entry: { type: 'SEQ', members: [{ type: 'SYMBOL', name: 'item' }, { type: 'STRING', value: ':' }, { type: 'SYMBOL', name: 'item' }] },
			holder: { type: 'SEQ', members: [{ type: 'STRING', value: '[' }, { type: 'ALIAS', named: true, value: 'entry', content: { type: 'SYMBOL', name: '_entry' } }, { type: 'STRING', value: ']' }] }
		};
		expect([...transparentReach(kinds, '_kind', new Set(['_kind']))]).toEqual(['_kind', '_entry']);
		expect([...transparentReach(kinds, 'holder', new Set(['_kind']))]).toEqual(['holder']);
	});

	it("so a token is the owner's only where it is the owner's own child, as a query sees it", () => {
		expect(childFields({ rules }, 'print_statement_chevron', { token: ';' })).toEqual({ fields: [], unfielded: false, mixed: false, arm: false });
		expect(childFields({ rules }, '_print_chevron_arguments', { token: ';' }).unfielded).toBe(true);
		expect(childFields({ rules }, 'print_statement_chevron', { token: '>>' }).unfielded).toBe(true);
	});
});

describe('terminalContentOf and isTerminalRootRule are one predicate for a lexical leaf', () => {
	const str = { type: 'STRING', value: 'a' };
	const pattern = { type: 'PATTERN', value: 'a+' };
	const token = { type: 'TOKEN', content: pattern };
	const immediate = { type: 'IMMEDIATE_TOKEN', content: pattern };
	const prec = (content: unknown) => ({ type: 'PREC', value: 1, content });
	const never = () => false;

	it.each([
		['a string', str],
		['a pattern', pattern],
		['a token', token],
		['an immediate token', immediate],
		['a token under prec', prec(token)],
		['an immediate token under prec', prec(immediate)]
	])('%s is terminal content and a terminal root', (_name, rule) => {
		expect(terminalContentOf(rule as never, never)).toBe(true);
		expect(isTerminalRootRule(rule as never)).toBe(true);
	});

	it.each([
		['a terminal symbol', { type: 'SYMBOL', name: 'word' }],
		['an alias of a terminal symbol', { type: 'ALIAS', named: true, value: 'w', content: { type: 'SYMBOL', name: 'word' } }],
		['a choice of terminal arms', { type: 'CHOICE', members: [str, { type: 'SYMBOL', name: 'word' }] }]
	])('prec over %s is terminal content', (_name, inner) => {
		const terminal = (name: string): boolean => name === 'word';
		expect(terminalContentOf(prec(inner) as never, terminal)).toBe(true);
		expect(terminalContentOf(prec(prec(inner)) as never, terminal)).toBe(true);
		expect(terminalContentOf(prec({ type: 'SYMBOL', name: 'other' }) as never, terminal)).toBe(false);
	});

	it('a sequence is neither', () => {
		const seq = { type: 'SEQ', members: [str, pattern] };
		expect(terminalContentOf(seq as never, never)).toBe(false);
		expect(isTerminalRootRule(seq as never)).toBe(false);
	});
});

describe('precedenceEntryOf', () => {
	it("reads a precedences entry in every form a runtime hands it as tree-sitter does: a bare string and a STRING are a named level, a SYMBOL is a rule, with nothing else kept", () => {
		expect(['level', { type: 'STRING', value: 'level' }, { type: 'SYMBOL', name: 'rule', inline: false }].map(precedenceEntryOf)).toEqual([
			{ type: 'STRING', value: 'level' },
			{ type: 'STRING', value: 'level' },
			{ type: 'SYMBOL', name: 'rule' }
		]);
	});

	it('reads nothing from an entry that is neither a level nor a rule', () => {
		expect([{ type: 'PATTERN', value: 'x' }, /x/, { type: 'SEQ', members: [] }, 7].map(precedenceEntryOf)).toEqual([undefined, undefined, undefined, undefined]);
	});
});

describe('separatedListBodyInfo: a list whose last separator may bring one element of a kind of its own', () => {
	const sym = (name: string) => ({ type: 'SYMBOL', name });
	const str = (value: string) => ({ type: 'STRING', value });
	const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
	const choice = (...members: unknown[]) => ({ type: 'CHOICE', members });
	const optional = (content: unknown) => choice(content, { type: 'BLANK' });
	const field = (content: unknown) => ({ type: 'FIELD', name: 'item', content });
	const run = { type: 'REPEAT', content: seq(str(';'), sym('statement')) };
	const listWith = (added: unknown) => seq(sym('statement'), run, optional(seq(str(';'), optional(added))));
	const list = listWith(sym('label'));
	const read = (body: unknown) => separatedListBodyInfo(body as never, symbols);
	const reading = {
		form: 'head',
		element: sym('statement'),
		separatorRule: str(';'),
		repeat: run,
		trailing: 'optional',
		final: choice(sym('statement'), sym('label')),
		finalKinds: ['label'],
		lastElementNoTrailingKinds: ['label']
	};

	it('reads it as a head list whose final position takes that kind too, with no separator after it', () => {
		expect(read(list)).toMatchObject(reading);
	});

	it('reads that list beside the added kind written alone as the same list, in either order', () => {
		expect(read(choice(list, sym('label')))).toMatchObject(reading);
		expect(read(choice(sym('label'), list))).toMatchObject(reading);
	});

	it('gives the final position the field the elements carry', () => {
		const fieldedRun = { type: 'REPEAT', content: seq(str(';'), field(sym('statement'))) };
		const fielded = seq(field(sym('statement')), fieldedRun, optional(seq(str(';'), optional(field(sym('label'))))));
		expect(read(fielded)).toMatchObject({ final: field(choice(sym('statement'), sym('label'))), finalKinds: ['label'] });
		expect(read(choice(fielded, field(sym('label'))))).toMatchObject({ finalKinds: ['label'] });
	});

	it('is no list when the last separator brings the repeated element, a hidden symbol, a literal or another separator', () => {
		for (const added of [sym('statement'), sym('_label'), str('x')]) expect(read(listWith(added))).toBeNull();
		expect(read(seq(sym('statement'), run, optional(seq(str(','), optional(sym('label'))))))).toBeNull();
	});

	it('is no list beside an arm that is no element of it', () => {
		expect(read(choice(list, sym('other')))).toBeNull();
	});

	it('maps every position an element stands in', () => {
		const seen: unknown[] = [];
		const mapped = mapListElements(choice(list, sym('label')) as never, symbols, (element) => {
			seen.push(element);
			return field(element) as never;
		});
		expect(seen).toEqual([sym('statement'), sym('statement'), sym('label'), sym('label')]);
		expect(mapped).toEqual(
			choice(
				seq(field(sym('statement')), { type: 'REPEAT', content: seq(str(';'), field(sym('statement'))) }, optional(seq(str(';'), optional(field(sym('label')))))),
				field(sym('label'))
			)
		);
		expect(mapListElements(seq(sym('statement'), run) as never, symbols, (element) => element)).toBeNull();
	});
});
