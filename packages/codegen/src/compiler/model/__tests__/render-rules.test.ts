import { describe, expect, it } from 'vitest';
import { spacingLabelOf } from '../../../dsl/primitives/spacing.ts';
import { DEDENT_TEXT, INDENT_TEXT } from '@semmetree/model/spacing';
import type { NodeMap } from '../../types.ts';
import type { RenderRule } from '@semmetree/model/rule';
import { flanksOf, isSeamChoice, mixedSeamChoices, resolveRenderRules, seamChoiceDefault, seamPartOf, seamRenderRules, spaceRenderRules, spacedSeparatorOf, spacingSitesOf } from '../render-rules.ts';
import { AssembledBranch, AssembledEnum, AssembledKeyword, AssembledPattern, AssembledSupertype, AssembledPunctuation } from '../node-map.ts';
import { preference } from '../../../dsl/primitives/preference.ts';
import { formatPreferencePath } from '../../../dsl/primitives/preference-path.ts';
import { stampDisplay } from '../display-name.ts';
import { FIXTURE_LINE_ENDINGS } from '../../../__tests__/helpers/node-map-fixtures.ts';
import { joinsOutsideLists } from '../join-seams/index.ts';
import { NO_JOINS } from '@semmetree/model/join-seams';

const sym = (name: string, extra: object = {}): RenderRule =>
	({ type: 'SYMBOL', name, nonterminal: true, ...extra }) as unknown as RenderRule;
const str = (value: string): RenderRule => ({ type: 'STRING', value, nonterminal: false }) as unknown as RenderRule;
const seq = (...members: RenderRule[]): RenderRule => ({ type: 'SEQ', members, nonterminal: true }) as unknown as RenderRule;
const choice = (...members: RenderRule[]): RenderRule => ({ type: 'CHOICE', members, nonterminal: true }) as unknown as RenderRule;

const kindEntries = [
	{ kind: 'comma', anon: true, symbolName: ',', literalText: ',', member: 'Comma', id: 5 },
	{ kind: 'lparen', anon: true, symbolName: '(', literalText: '(', member: 'Lparen', id: 7 },
	{ kind: 'rparen', anon: true, symbolName: ')', literalText: ')', member: 'Rparen', id: 8 },
	{ kind: 'lbrace', anon: true, symbolName: '{', literalText: '{', member: 'Lbrace', id: 9 },
	{ kind: 'fn', anon: true, symbolName: 'fn', literalText: 'fn', member: 'Fn', id: 10 },
	{ kind: 'semi', anon: true, symbolName: ';', literalText: ';', member: 'Semi', id: 11 },
	{ kind: 'dquote', anon: true, symbolName: '"', literalText: '"', member: 'Dquote', id: 12 },
	{ kind: 'tight', member: 'Tight', id: 90 },
	{ kind: 'space', member: 'Space', id: 91 },
	{ kind: 'newline', member: 'Newline', id: 92 },
	{ kind: 'blankline', member: 'Blankline', id: 93 }
] as never;

function nodeMapOf(
	rules: Record<string, RenderRule>,
	slots: Record<string, string>,
	opts: { whitespace?: boolean; externals?: string[]; supertypes?: Record<string, string[]>; slotKinds?: Record<string, string[]>; extrasRun?: RegExp } = {}
): NodeMap {
	const nodes = new Map<string, unknown>();
	const stub = (kind: string) => ({ kind, display: stampDisplay(kind, undefined, [], 'phantom'), endTerminals: [] });
	for (const kind of Object.keys(rules)) nodes.set(kind, stub(kind));
	const whitespace = ['_tight', '_space', '_newline', '_blankline', '_indent', '_dedent'];
	if (opts.whitespace !== false) for (const w of whitespace) nodes.set(w, stub(w));
	const supertypes = { _layout: opts.whitespace === false ? [] : whitespace, ...opts.supertypes };
	for (const [supertype, members] of Object.entries(supertypes)) {
		nodes.set(
			supertype,
			new AssembledSupertype(
				supertype,
				{ type: 'SUPERTYPE', name: supertype, subtypes: members, nonterminal: true } as never,
				members.map((name) => ({ name }))
			, { kindEntries })
		);
	}
	const slotsById = new Map(
		Object.entries(slots).map(([id, name]) => [
			id,
			{ name, sourceRuleIds: [id], values: (opts.slotKinds?.[id] ?? []).map((kind) => ({ node: { kind }, multiplicity: 'array' })) }
		])
	);
	return {
		name: 'test',
		nodes,
		normalizedRules: rules,
		slotByRuleId: new Map(Object.keys(rules).map((kind) => [kind, slotsById])),
		externals: (opts.externals ?? []).map((name) => ({ type: 'SYMBOL' as const, name })),
		nodelessExtrasRun: opts.extrasRun,
		lineEndings: FIXTURE_LINE_ENDINGS
	} as unknown as NodeMap;
}

const commaList = (extra: object = {}): RenderRule =>
	sym('item', { id: 'r1', multiplicity: 'array', fieldName: 'items', separator: { value: str(',') }, ...extra });

describe('spaceRenderRules', () => {
	it('rewrites a comma repeat into a three-part separator whose choices carry the label and the default', () => {
		const out = spaceRenderRules({ nodeMap: nodeMapOf({ list: commaList() }, { r1: 'items' }), kindEntries });
		const spaced = spacedSeparatorOf(out.rules.list!)!;
		expect(spaced.token).toEqual(str(','));
		expect(spaced.before).toEqual({
			fieldName: 'items_separator_space_before',
			spacing: { at: 'separator', token: 'comma', side: 'before' },
			defaultArm: 'space',
			arms: ['tight', 'space', 'newline', 'blankline']
		});
		expect(spacingLabelOf(spaced.after!.spacing)).toBe('comma_separator_space_after');
		const choice = (out.rules.list as unknown as { separator: { value: { members: unknown[] } } }).separator.value.members[0] as {
			members: { name: string; spacing: object; arm: string; default?: true }[];
		};
		expect(choice.members.map((m) => m.name)).toEqual(['_tight', '_space', '_newline', '_blankline']);
		expect(choice.members[1]).toMatchObject({ spacing: { at: 'separator', token: 'comma', side: 'before' }, arm: 'space', default: true });
	});

	it('defaults a gap to tight when the layout supertype has no space member', () => {
		const nodeMap = nodeMapOf({ list: commaList() }, { r1: 'items' }, { supertypes: { _layout: ['_tight', '_newline', '_blankline'] } });
		const spaced = spacedSeparatorOf(spaceRenderRules({ nodeMap, kindEntries }).rules.list!)!;
		expect(spaced.before?.defaultArm).toBe('tight');
		expect(spaced.before?.arms).toEqual(['tight', 'newline', 'blankline']);
	});

	it('gives an unseparated repeat the empty gap choice as its separator', () => {
		const block = sym('statement', { id: 'r2', multiplicity: 'array', fieldName: 'statements' });
		const out = spaceRenderRules({ nodeMap: nodeMapOf({ block }, { r2: 'statements' }), kindEntries });
		const spaced = spacedSeparatorOf(out.rules.block!)!;
		expect(spaced.before).toBeUndefined();
		expect(spaced.token).toBeUndefined();
		expect(spaced.after).toEqual({
			fieldName: 'statements_separator_space',
			spacing: { at: 'separator', token: 'empty' },
			defaultArm: 'space',
			arms: ['tight', 'space', 'newline', 'blankline']
		});
	});

	it('leaves tokenized, immediate and external repeats alone', () => {
		const rules = {
			tokenized: commaList({ id: 'r1', tokenized: true }),
			immediate: seq(sym('frag', { id: 'r3', multiplicity: 'array', fieldName: 'frags', immediate: true })),
			external: sym('_newline', { id: 'r4', multiplicity: 'array', fieldName: 'lines' }),
			leaf: sym('piece', { id: 'r5', multiplicity: 'array', fieldName: 'pieces' }),
			piece: sym('x', { tokenized: true })
		};
		const nodeMap = nodeMapOf(rules, { r1: 'items', r3: 'frags', r4: 'lines', r5: 'pieces' }, { externals: ['_newline'] });
		const out = spaceRenderRules({ nodeMap, kindEntries });
		expect(out.rules).toEqual(rules);
		expect(spacingSitesOf(out, nodeMap)).toEqual([]);
	});

	it('spaces a separated list whose element may be a token, but not a glued repeat', () => {
		const choice = (members: RenderRule[], extra: object): RenderRule =>
			({ type: 'CHOICE', members, nonterminal: true, ...extra }) as unknown as RenderRule;
		const rules = {
			enums: choice([sym('word'), sym('number')], { id: 'r6', multiplicity: 'nonEmptyArray', fieldName: 'content', separator: { value: str(',') } }),
			glued: choice([sym('chars'), sym('number')], { id: 'r7', multiplicity: 'array', fieldName: 'pieces' }),
			word: sym('x'),
			number: sym('n', { tokenized: true }),
			chars: sym('c', { tokenized: true })
		};
		const nodeMap = nodeMapOf(rules, { r6: 'content', r7: 'pieces' });
		const out = spaceRenderRules({ nodeMap, kindEntries });
		expect(spacingSitesOf(out, nodeMap).map((s) => `${s.kind}.${s.address}`)).toEqual([
			'enums.content_separator_space_before',
			'enums.content_separator_space_after'
		]);
	});

	it('spaces only rules the slot table knows', () => {
		const out = spaceRenderRules({ nodeMap: nodeMapOf({ list: commaList() }, {}), kindEntries });
		expect(spacedSeparatorOf(out.rules.list!)).toBeUndefined();
	});

	it('returns the rules untouched when the layout supertype is empty', () => {
		const rules = { list: commaList() };
		const out = spaceRenderRules({ nodeMap: nodeMapOf(rules, { r1: 'items' }, { whitespace: false }), kindEntries });
		expect(out.rules).toBe(rules);
	});

	it('resolves a separator gap from the options block by kind, then supertype, then wildcard, then space', () => {
		const rules = {
			a: commaList({ id: 'ra' }),
			b: commaList({ id: 'rb' }),
			c: commaList({ id: 'rc' }),
			d: commaList({ id: 'rd' })
		};
		const nodeMap = nodeMapOf(rules, { ra: 'items', rb: 'items', rc: 'items', rd: 'items' }, { supertypes: { _expression: ['b'] } });
		const config = {
			nodeMap,
			kindEntries,
			options: {
				a: { 'items:/separator/","/after': preference('tight') },
				expression: { 'items:/separator/","/after': preference('tight') },
				_: { 'items:/separator/","/after': preference('newline') }
			}
		} as never;
		const out = resolveRenderRules(config, () => {}).spaced;
		const after = (kind: string) => spacedSeparatorOf(out.rules[kind]!)!.after!.defaultArm;
		const before = (kind: string) => spacedSeparatorOf(out.rules[kind]!)!.before!.defaultArm;
		expect(after('a')).toBe('tight');
		expect(after('b')).toBe('tight');
		expect(after('c')).toBe('newline');
		expect(before('c')).toBe('space');
		expect(spacingSitesOf(out, nodeMap).map((s) => `${s.kind}.${s.slot} ${s.label}=${s.defaultArm} @${s.address}`)).toEqual([
			'a.items comma_separator_space_before=space @items_separator_space_before',
			'a.items comma_separator_space_after=tight @items_separator_space_after',
			'b.items comma_separator_space_before=space @items_separator_space_before',
			'b.items comma_separator_space_after=tight @items_separator_space_after',
			'c.items comma_separator_space_before=space @items_separator_space_before',
			'c.items comma_separator_space_after=newline @items_separator_space_after',
			'd.items comma_separator_space_before=space @items_separator_space_before',
			'd.items comma_separator_space_after=newline @items_separator_space_after'
		]);
	});

	const flankText = new Map([
		['indent', INDENT_TEXT],
		['dedent', DEDENT_TEXT]
	]);

	it('wraps the single unseparated array of a kind in start and end choices when the grammar renders indentation', () => {
		const block = seq(str('{'), sym('statement', { id: 'r2', multiplicity: 'array', fieldName: 'statements' }), str('}'));
		const nodeMap = nodeMapOf({ block }, { r2: 'statements' });
		const config = {
			nodeMap,
			kindEntries,
			whitespaceText: flankText,
			options: { block: { 'statements:/start': preference('indent'), 'statements:/end': preference('dedent') } }
		} as never;
		const out = resolveRenderRules(config, () => {}).spaced;
		const wrapper = (out.rules.block as unknown as { members: RenderRule[] }).members[1]!;
		const flanks = flanksOf(wrapper)!;
		const arms = ['tight', 'space', 'newline', 'blankline', 'indent', 'dedent'];
		expect(flanks.start).toEqual({ fieldName: 'statements_start', spacing: { at: 'flank', kind: 'block', side: 'start' }, defaultArm: 'indent', arms });
		expect(flanks.end).toEqual({ fieldName: 'statements_end', spacing: { at: 'flank', kind: 'block', side: 'end' }, defaultArm: 'dedent', arms });
		expect(spacingLabelOf(spacedSeparatorOf(flanks.inner)!.after!.spacing)).toBe('empty_separator_space');
		expect(spacingSitesOf(out, nodeMap).map((s) => `${s.address}=${s.defaultArm}`)).toEqual([
			'block_start=indent',
			'statements_separator_space=space',
			'block_end=dedent'
		]);
	});

	it('flanks a separated list too, leaves arrays unflanked without indentation, and gives none to a kind holding two arrays', () => {
		const list = commaList();
		const flanked = spaceRenderRules({ nodeMap: nodeMapOf({ list }, { r1: 'items' }), kindEntries, whitespaceText: flankText });
		expect(flanksOf(flanked.rules.list!)?.start.fieldName).toBe('items_start');
		expect(spacedSeparatorOf(flanksOf(flanked.rules.list!)!.inner)?.token).toEqual(str(','));
		const block = seq(sym('statement', { id: 'r2', multiplicity: 'array', fieldName: 'statements' }));
		expect(flanksOf((spaceRenderRules({ nodeMap: nodeMapOf({ block }, { r2: 'statements' }), kindEntries }).rules.block as unknown as { members: RenderRule[] }).members[0]!)).toBeUndefined();
		const two = seq(
			sym('a', { id: 'r3', multiplicity: 'array', fieldName: 'heads' }),
			sym('b', { id: 'r4', multiplicity: 'array', fieldName: 'tails' })
		);
		const out = spaceRenderRules({ nodeMap: nodeMapOf({ two }, { r3: 'heads', r4: 'tails' }), kindEntries, whitespaceText: flankText });
		expect(membersOf(out.rules.two!).map((m) => flanksOf(m))).toEqual([undefined, undefined]);
	});

	it('spaces a choice-of-literals separator like a literal one, naming the gap by the list kind', () => {
		const sep = { type: 'CHOICE', members: [str(','), str(';')] } as unknown as RenderRule;
		const list = sym('member', { id: 'r9', multiplicity: 'nonEmptyArray', fieldName: 'content', separator: { value: sep } });
		const config = { nodeMap: nodeMapOf({ object_type_content: list }, { r9: 'content' }), kindEntries };
		const out = spaceRenderRules(config);
		expect(spacingSitesOf(out, config.nodeMap).map((s) => `${s.address}:${s.label}`)).toEqual([
			'content_separator_space_before:object_type_content_separator_space_before',
			'content_separator_space_after:object_type_content_separator_space_after'
		]);
		expect(spacedSeparatorOf(out.rules.object_type_content!)?.token).toBe(sep);
	});
});

const seamed = (rules: Record<string, RenderRule>, slots: Record<string, string> = {}, extra: object = {}) => {
	const config = { nodeMap: nodeMapOf(rules, slots), kindEntries, ...extra };
	return { config, out: seamRenderRules(spaceRenderRules(config), config) };
};
const membersOf = (rule: RenderRule): RenderRule[] => (rule as unknown as { members: RenderRule[] }).members;
const memberNames = (rule: RenderRule): string[] =>
	membersOf(rule).map((m) => (isSeamChoice(m) ? `S(${seamPartOf(m).fieldName})` : ((m as { value?: string }).value ?? (m as { name?: string }).name ?? (m as { type: string }).type)));

describe('seamRenderRules', () => {
	it('injects a token seam choice on the token side of every seam, keywords included, skipping seq edges', () => {
		const call = seq(str('fn'), sym('name'), str('('), sym('params'), str(')'));
		const { out, config } = seamed({ call });
		expect(memberNames(out.rules.call!)).toEqual(['fn', 'S(fn_after)', 'name', 'S(lparen_before)', '(', 'S(lparen_after)', 'params', 'S(rparen_before)', ')']);
		expect(seamPartOf(membersOf(out.rules.call!)[3]!)).toEqual({ fieldName: 'lparen_before', spacing: { at: 'seam', token: 'lparen', side: 'before' }, defaultArm: 'space', arms: ['tight', 'space', 'newline', 'blankline'] });
		expect(spacingSitesOf(out, config.nodeMap).map((s) => `${s.kind}.${s.slot} ${s.label}=${s.defaultArm} @${s.address} ${s.spacing?.at}`)).toEqual([
			'call.fn fn_after=space @fn_after seam',
			'call.lparen lparen_before=space @lparen_before seam',
			'call.lparen lparen_after=space @lparen_after seam',
			'call.rparen rparen_before=space @rparen_before seam'
		]);
	});

	it('resolves a keyword seam no row reaches to space with the word-default origin, and a punctuation seam to the fallback', () => {
		const rules = { call: seq(str('fn'), sym('name'), str('('), sym('params')) };
		const originsWith = (word: boolean) => {
			const config = { nodeMap: nodeMapOf(rules, {}), kindEntries };
			config.nodeMap.nodes.set('fn', (word ? new AssembledKeyword('fn', str('fn') as never, { kindEntries }) : new AssembledPunctuation('fn', str('fn') as never, { kindEntries, hidden: false })) as never);
			const members = membersOf(seamRenderRules(spaceRenderRules(config), config).rules.call!);
			return { names: memberNames({ members } as never), fn: seamChoiceDefault(members[1]!), lparen: seamChoiceDefault(members[3]!) };
		};
		const word = originsWith(true);
		expect(word.names).toEqual(['fn', 'S(fn_after)', 'name', 'S(lparen_before)', '(', 'S(lparen_after)', 'params']);
		expect(word.fn).toMatchObject({ arm: 'space', origin: 'word-default' });
		expect(word.lparen).toMatchObject({ arm: 'space', origin: 'fallback' });
		expect(originsWith(false).fn).toMatchObject({ arm: 'space', origin: 'fallback' });
	});

	it('gives a field holding a keyword literal its own seams, and a field holding the literal shown as a named kind none, spaced as that kind is', () => {
		const namesWith = (name: RenderRule) => {
			const config = { nodeMap: nodeMapOf({ ctor: seq(name, str('('), sym('params')) }, {}), kindEntries };
			config.nodeMap.nodes.set('fn', new AssembledKeyword('fn', str('fn') as never, { kindEntries }) as never);
			return memberNames(seamRenderRules(spaceRenderRules(config), config).rules.ctor!);
		};
		const keyword = sym('fn', { literal: 'fn', fieldName: 'name', nonterminal: false });
		expect(namesWith(keyword)).toEqual(['fn', 'S(name_after)', 'S(lparen_before)', '(', 'S(lparen_after)', 'params']);
		expect(namesWith({ ...keyword, aliasedTo: 'property_identifier' } as RenderRule)).toEqual(['fn', 'S(lparen_before)', '(', 'S(lparen_after)', 'params']);
	});

	it('seats a token seam inside a choice arm that references a visible punctuation kind, by the literal text, and leaves a keyword or hidden arm alone', () => {
		const entries = [
			...(kindEntries as never as object[]),
			{ kind: 'dot', anon: true, symbolName: '.', literalText: '.', member: 'Dot', id: 20 },
			{ kind: 'qmark_dot', anon: true, symbolName: '?.', literalText: '?.', member: 'QmarkDot', id: 21 }
		] as never;
		const armsOf = (arm: RenderRule, node: object) => {
			const member = seq(sym('object'), choice(str('.'), arm), sym('property'));
			const config = { nodeMap: nodeMapOf({ member }, {}), kindEntries: entries };
			config.nodeMap.nodes.set('arm_kind', node as never);
			const out = seamRenderRules(spaceRenderRules(config), config);
			const group = membersOf(out.rules.member!).find((m) => (m as { type: string }).type === 'CHOICE' && !isSeamChoice(m))!;
			return membersOf(group).map((m) => ((m as { members?: unknown }).members === undefined ? [(m as { name?: string }).name ?? (m as { value?: string }).value!] : memberNames(m)));
		};
		const arm = sym('arm_kind', { fieldName: 'dot' });
		const chain = new AssembledPunctuation('arm_kind', str('?.') as never, { kindEntries, hidden: false });
		expect(armsOf(arm, chain)[1]).toEqual(['S(qmark_dot_before)', 'arm_kind', 'S(qmark_dot_after)']);
		expect(armsOf(arm, new AssembledPunctuation('arm_kind', str('?.') as never, { kindEntries }))[1]).toEqual(['arm_kind']);
		expect(armsOf(arm, new AssembledKeyword('arm_kind', str('?.') as never, { kindEntries }))[1]).toEqual(['arm_kind']);
	});

	it('seats the seams of a keyword slot that is a member of an arm, or an arm of a choice of different slots, as in a flat seq', () => {
		const armsOf = (group: RenderRule) => {
			const config = { nodeMap: nodeMapOf({ member: seq(sym('object'), group, sym('index')) }, {}), kindEntries };
			for (const kind of ['kw_a', 'kw_b']) config.nodeMap.nodes.set(kind, new AssembledKeyword(kind, str(kind) as never, { kindEntries }) as never);
			const out = seamRenderRules(spaceRenderRules(config), config);
			const choiceOf = membersOf(out.rules.member!).find((m) => (m as { type: string }).type === 'CHOICE' && !isSeamChoice(m))!;
			return membersOf(choiceOf).map((m) => ((m as { members?: unknown }).members === undefined ? [(m as { name: string }).name] : memberNames(m)));
		};
		const a = sym('kw_a', { fieldName: 'a', multiplicity: 'optional' });
		const b = sym('kw_b', { fieldName: 'b', multiplicity: 'optional' });
		expect(armsOf(choice(seq(a, b), seq(b, a)))).toEqual([
			['S(a_before)', 'kw_a', 'S(a_after)', 'S(b_before)', 'kw_b', 'S(b_after)'],
			['S(b_before)', 'kw_b', 'S(b_after)', 'S(a_before)', 'kw_a', 'S(a_after)']
		]);
		expect(armsOf(choice(sym('kw_a', { fieldName: 'a' }), sym('kw_b', { fieldName: 'b' })))).toEqual([
			['S(a_before)', 'kw_a', 'S(a_after)'],
			['S(b_before)', 'kw_b', 'S(b_after)']
		]);
	});

	it('seats token seams around a reference to a visible punctuation kind that sits in a seq, optional or not', () => {
		const entries = [...(kindEntries as never as object[]), { kind: 'qmark_dot', anon: true, symbolName: '?.', literalText: '?.', member: 'QmarkDot', id: 21 }] as never;
		const namesWith = (node: object, multiplicity?: string) => {
			const member = seq(sym('object'), sym('arm_kind', { fieldName: 'chain', ...(multiplicity === undefined ? {} : { multiplicity }) }), sym('index'));
			const config = { nodeMap: nodeMapOf({ member }, {}), kindEntries: entries };
			config.nodeMap.nodes.set('arm_kind', node as never);
			return memberNames(seamRenderRules(spaceRenderRules(config), config).rules.member!);
		};
		const chain = new AssembledPunctuation('arm_kind', str('?.') as never, { kindEntries, hidden: false });
		expect(namesWith(chain, 'optional')).toEqual(['object', 'S(qmark_dot_before)', 'arm_kind', 'S(qmark_dot_after)', 'index']);
		expect(namesWith(chain)).toEqual(['object', 'S(qmark_dot_before)', 'arm_kind', 'S(qmark_dot_after)', 'index']);
		expect(namesWith(new AssembledKeyword('arm_kind', str('?.') as never, { kindEntries }))).toEqual(['object', 'S(chain_before)', 'arm_kind', 'S(chain_after)', 'index']);
	});

	it('gives no arm of an immediate token choice a before seam, as an enum or inside a seq', () => {
		const entries = [
			...(kindEntries as never as object[]),
			{ kind: 'qmark', anon: true, symbolName: '?', literalText: '?', member: 'Qmark', id: 22 },
			{ kind: 'bang', anon: true, symbolName: '!', literalText: '!', member: 'Bang', id: 23 }
		] as never;
		const marks = (): RenderRule => ({ ...choice(str('?'), str('!')), tokenized: true, immediate: true }) as unknown as RenderRule;
		const armNames = (group: RenderRule) => membersOf(group).map((m) => memberNames(m));
		const enumConfig = { nodeMap: nodeMapOf({ mark: marks() }, {}), kindEntries: entries };
		enumConfig.nodeMap.nodes.set('mark', new AssembledEnum('mark', marks() as never, { kindEntries: entries }) as never);
		expect(armNames(seamRenderRules(spaceRenderRules(enumConfig), enumConfig).rules.mark!)).toEqual([
			['?', 'S(qmark_after)'],
			['!', 'S(bang_after)']
		]);
		const { out } = seamed({ call: seq(sym('name'), marks()) }, {}, { kindEntries: entries });
		const group = membersOf(out.rules.call!).find((m) => (m as { type: string }).type === 'CHOICE' && !isSeamChoice(m))!;
		expect(membersOf(group).map((m) => (m as { value?: string }).value ?? memberNames(m))).toEqual(['?', '!']);
	});

	it('defaults to space where the seam-stamping dry run baked a space', () => {
		const spacedParen = { ...str(')'), staticSeamBefore: 'spaced' } as unknown as RenderRule;
		const { out } = seamed({ call: seq(sym('x'), spacedParen) });
		expect(seamPartOf(membersOf(out.rules.call!)[1]!).defaultArm).toBe('space');
	});

	it('gives two adjacent tokens both sites on the one seam, left after then right before', () => {
		const { out } = seamed({ body: seq(sym('x'), str(')'), str('{'), sym('y')) });
		expect(memberNames(out.rules.body!)).toEqual(['x', 'S(rparen_before)', ')', 'S(rparen_after)', 'S(lbrace_before)', '{', 'S(lbrace_after)', 'y']);
	});

	it('resolves a seam from the options block by kind, then supertype, then wildcard, then the stamp', () => {
		const rules = { a: seq(sym('x'), str('(')), b: seq(sym('x'), str('(')), c: seq(sym('x'), str('(')), d: seq(sym('x'), str('(')) };
		const config = {
			nodeMap: nodeMapOf(rules, {}, { supertypes: { _expression: ['b'] } }),
			kindEntries,
			options: {
				a: { '"("/before': preference('space') },
				expression: { '"("/before': preference('tight') },
				_: { '"("/before': preference('newline') }
			}
		} as never;
		const out = resolveRenderRules(config, () => {}).seamed;
		const arm = (kind: string) => seamPartOf(membersOf(out.rules[kind]!)[1]!).defaultArm;
		expect([arm('a'), arm('b'), arm('c'), arm('d')]).toEqual(['space', 'tight', 'newline', 'newline']);
	});

	it('leaves separators, flanks, whitespace-only literals, optional literals and inlined helper rules alone', () => {
		const rules = {
			list: seq(str('('), commaList(), str(')')),
			owner: seq(sym('_helper', { inline: true })),
			_helper: seq(str('('), sym('x')),
			blank: seq(sym('x'), str(' '), sym('y')),
			opt: seq(sym('x'), { ...str(';'), multiplicity: 'optional' } as unknown as RenderRule)
		};
		const { out, config } = seamed(rules, { r1: 'items' });
		expect(spacedSeparatorOf(membersOf(out.rules.list!)[2]!)?.token).toEqual(str(','));
		expect(memberNames(out.rules.list!)).toEqual(['(', 'S(lparen_after)', 'item', 'S(rparen_before)', ')']);
		expect(out.rules._helper).toBe(rules._helper);
		expect(out.rules.blank).toBe(rules.blank);
		expect(out.rules.opt).toBe(rules.opt);
		expect(spacingSitesOf(out, config.nodeMap).filter((s) => s.spacing?.at === 'seam').map((s) => s.kind)).toEqual(['list', 'list']);
	});

	it('treats a slot that is a choice of literals, or a fielded literal, as a seam named by the slot', () => {
		const op = (value: string): RenderRule => ({ type: 'STRING', value, nonterminal: false, fieldName: 'operator' }) as unknown as RenderRule;
		const rules = {
			binary: seq(
				sym('left'),
				{ type: 'CHOICE', nonterminal: true, members: [op('+'), { type: 'CHOICE', nonterminal: true, fieldName: 'operator', members: [str('=='), str('and')] }] } as unknown as RenderRule,
				sym('right')
			),
			unary: seq({ type: 'STRING', value: '-', nonterminal: true, fieldName: 'Sign' } as unknown as RenderRule, sym('x')),
			linked: seq(sym('a'), { type: 'CHOICE', nonterminal: true, members: [sym('plus', { literal: '+', fieldName: 'operator' }), { type: 'CHOICE', nonterminal: true, fieldName: 'operator', members: [sym('minus', { literal: '-' })] }] } as unknown as RenderRule, sym('b')),
			mixed: seq(sym('a'), { type: 'CHOICE', nonterminal: true, members: [op('+'), sym('kw')] } as unknown as RenderRule, sym('b')),
			words: seq(sym('a'), { type: 'CHOICE', nonterminal: true, members: [op('and'), op('or')] } as unknown as RenderRule, sym('b')),
			marker: seq(sym('readonly', { literal: 'readonly', fieldName: 'readonly' }), sym('x'))
		};
		const { out, config } = seamed(rules);
		expect(memberNames(out.rules.binary!).filter((m) => m.startsWith('S('))).toEqual(['S(operator_before)', 'S(operator_after)']);
		expect(memberNames(out.rules.unary!).filter((m) => m.startsWith('S('))).toEqual(['S(Sign_after)']);
		expect(memberNames(out.rules.linked!).filter((m) => m.startsWith('S('))).toEqual(['S(operator_before)', 'S(operator_after)']);
		expect(out.rules.mixed).toBe(rules.mixed);
		expect(memberNames(out.rules.words!).filter((m) => m.startsWith('S('))).toEqual(['S(operator_before)', 'S(operator_after)']);
		expect(memberNames(out.rules.marker!).filter((m) => m.startsWith('S('))).toEqual(['S(readonly_after)']);
		expect(spacingSitesOf(out, config.nodeMap).map((s) => `${s.kind}.${s.slot} @${s.address}`)).toEqual([
			'binary.operator @operator_before',
			'binary.operator @operator_after',
			'unary.Sign @Sign_after',
			'linked.operator @operator_before',
			'linked.operator @operator_after',
			'words.operator @operator_before',
			'words.operator @operator_after',
			'marker.readonly @readonly_after'
		]);
	});

	it('seats a token seam inside the choice arm that ends with the token, and leaves a choice that is one site alone', () => {
		// `for (init; cond)`: only the expression arm of the initializer ends in `;`,
		// so `semi_after` lives in that arm; the other arms meet `cond` bare.
		const initializer = choice(sym('decl', { fieldName: 'initializer' }), seq(sym('expr', { fieldName: 'initializer' }), str(';')), sym('empty', { fieldName: 'initializer' }));
		const { out, config } = seamed({ loop: seq(str('('), initializer, sym('cond'), str(')')) });
		const arms = membersOf(membersOf(out.rules.loop!)[2]!);
		const armShape = (arm: RenderRule): string[] | string => ((arm as { members?: unknown }).members === undefined ? (arm as { name: string }).name : memberNames(arm));
		expect(arms.map(armShape)).toEqual(['decl', ['expr', 'S(semi_before)', ';', 'S(semi_after)'], 'empty']);
		expect(spacingSitesOf(out, config.nodeMap).map((s) => s.address)).toContain('semi_after');
		// A choice of literals is one seam site named by the slot, not per arm.
		const opener = choice(str('{'), str('('));
		const one = seamed({ block: seq(sym('head'), { ...opener, fieldName: 'opening' } as RenderRule, sym('body')) });
		expect(spacingSitesOf(one.out, one.config.nodeMap).map((s) => s.address)).toEqual(['opening_before', 'opening_after']);
	});

	it('seats the arm seams of a choice nested in a choice, so a terminator of an automatic arm, a semicolon and a comma has all three', () => {
		const terminator = choice(choice(sym('auto'), str(';')), str(','));
		const { out, config } = seamed({ member: seq(sym('head'), { ...terminator, fieldName: 'terminator' } as RenderRule) });
		expect(spacingSitesOf(out, config.nodeMap).map((s) => s.address)).toEqual(expect.arrayContaining(['semi_before', 'comma_before']));
	});

	it('puts a seam inside a nested group whose edge member is a token, so an optional clause carries its opener seam', () => {
		const clause = { ...seq(str('='), sym('value')), multiplicity: 'optional' } as unknown as RenderRule;
		const ret = { ...seq(str('->'), sym('type')), staticSeamBefore: 'spaced' } as unknown as RenderRule;
		const tokens = [{ kind: 'dash_gt', anon: true, symbolName: '->', literalText: '->', member: 'DashGt', id: 11 }, { kind: 'eq', anon: true, symbolName: '=', literalText: '=', member: 'Eq', id: 12 }];
		const config = { nodeMap: nodeMapOf({ decl: seq(sym('pattern'), clause, ret, sym('body')) }, {}), kindEntries: [...(kindEntries as never[]), ...tokens] as never };
		const out = seamRenderRules(spaceRenderRules(config), config);
		const [pattern, clauseOut, retOut, body] = membersOf(out.rules.decl!);
		expect([pattern, body].map((m) => (m as { name: string }).name)).toEqual(['pattern', 'body']);
		expect(memberNames(clauseOut!)).toEqual(['S(eq_before)', '=', 'S(eq_after)', 'value']);
		expect((clauseOut as { multiplicity?: string }).multiplicity).toBe('optional');
		expect(seamPartOf(membersOf(clauseOut!)[0]!).defaultArm).toBe('space');
		expect(memberNames(retOut!)).toEqual(['S(dash_gt_before)', '->', 'S(dash_gt_after)', 'type']);
		expect(seamPartOf(membersOf(retOut!)[0]!).defaultArm).toBe('space');
		expect(spacingSitesOf(out, config.nodeMap).map((s) => s.address)).toEqual(['eq_before', 'eq_after', 'dash_gt_before', 'dash_gt_after']);
	});

	it('gives every compound seq kind its own before and after edge seams as first and last members, named by the kind', () => {
		const rules = {
			call: seq(sym('x'), str('(')),
			_helper: seq(str('('), sym('y')),
			owner: seq(sym('_helper', { inline: true })),
			_call: seq(sym('z')),
			pick: { type: 'CHOICE', nonterminal: true, members: [sym('a'), sym('b')] } as unknown as RenderRule
		};
		const nodeMap = nodeMapOf(rules, {});
		for (const kind of ['call', '_helper', '_call', 'pick'] as const) nodeMap.nodes.set(kind, new AssembledBranch(kind, rules[kind] as never, rules[kind], { kindEntries }));
		const config = { nodeMap, kindEntries, options: { call: { after: preference('newline') } } } as never;
		const out = resolveRenderRules(config, () => {}).seamed;
		expect(memberNames(out.rules.call!)).toEqual([
			'S(call_before)',
			'x',
			'S(lparen_before)',
			'(',
			'S(call_after)'
		]);
		const members = membersOf(out.rules.call!);
		expect(seamPartOf(members[0]!)).toEqual({ fieldName: 'call_before', spacing: { at: 'seam', token: 'call', side: 'before' }, defaultArm: 'space', arms: ['tight', 'space', 'newline', 'blankline'] });
		expect(seamPartOf(members[4]!)).toEqual({ fieldName: 'call_after', spacing: { at: 'seam', token: 'call', side: 'after' }, defaultArm: 'newline', edgeLiterals: ['lparen'], arms: ['tight', 'space', 'newline', 'blankline'] });
		expect(out.rules._helper).toBe(rules._helper);
		expect(out.rules._call).toBe(rules._call);
		expect(out.rules.pick).toBe(rules.pick);
		expect(spacingSitesOf(out, nodeMap).map((s) => s.address)).toEqual([
			'call_before',
			'lparen_before',
			'call_after'
		]);
	});

	it('cascades a token face declared grammar-wide onto the edge of every kind that opens or closes with that token', () => {
		// `arguments` opens with `(`: with no row of its own, its before-edge takes
		// the `_`-scope `"("/before` face as a cascaded default; a kind row still
		// overrides it, and a kind whose edge is a slot cascades nothing.
		const rules = {
			args: seq(str('('), sym('x'), str(')')),
			paren: seq(str('('), sym('y'), str(')')),
			call: seq(sym('f'), sym('args'))
		};
		const nodeMap = nodeMapOf(rules, {});
		for (const kind of ['args', 'paren', 'call'] as const) nodeMap.nodes.set(kind, new AssembledBranch(kind, rules[kind] as never, rules[kind], { kindEntries }));
		const config = {
			nodeMap,
			kindEntries,
			options: { _: { '"("/before': preference('tight'), '")"/after': preference('newline') }, paren: { before: preference('space') } }
		} as never;
		const out = resolveRenderRules(config, () => {}).seamed;
		const edge = (kind: string, index: number) => {
			const choice = membersOf(out.rules[kind]!)[index]!;
			const part = seamPartOf(choice);
			return { fieldName: part.fieldName, defaultArm: part.defaultArm, edgeLiterals: part.edgeLiterals, origin: seamChoiceDefault(choice)?.origin };
		};
		expect(edge('args', 0)).toEqual({ fieldName: 'args_before', defaultArm: 'tight', origin: 'cascade', edgeLiterals: ['lparen'] });
		expect(edge('args', 6)).toEqual({ fieldName: 'args_after', defaultArm: 'newline', origin: 'cascade', edgeLiterals: ['rparen'] });
		expect(edge('paren', 0)).toEqual({ fieldName: 'paren_before', defaultArm: 'space', origin: 'preference', edgeLiterals: ['lparen'] });
		expect(edge('call', 0)).toEqual({ fieldName: 'call_before', defaultArm: 'space', origin: 'fallback', edgeLiterals: undefined });
		expect(seamPartOf(membersOf(out.rules.call!)[0]!).edgeLiterals).toBeUndefined();
		expect(spacingSitesOf(out, nodeMap).find((s) => s.address === 'args_before')?.edgeLiterals).toEqual(['lparen']);
	});

	it('marks a token face a kind row declares space as padding, and no other site', () => {
		const rules = { braced: seq(str('('), sym('body'), str(')')) };
		const nodeMap = nodeMapOf(rules, {});
		nodeMap.nodes.set('braced', new AssembledBranch('braced', rules.braced as never, rules.braced, { kindEntries }));
		const options = { braced: { '"("/after': preference('space'), '")"/before': preference('tight'), before: preference('space') } };
		const out = resolveRenderRules({ nodeMap, kindEntries, options } as never, () => {}).seamed;
		const sites = spacingSitesOf(out, nodeMap);
		expect(sites.filter((site) => site.padding).map((site) => site.address)).toEqual(['lparen_after']);
		expect(sites.map((site) => site.address)).toContain('braced_before');
	});

	it('cascades a token-set edge only when every token of its choice resolves to one declared face', () => {
		const entries = [
			...(kindEntries as never as object[]),
			{ kind: 'dot_dot', anon: true, symbolName: '..', literalText: '..', member: 'DotDot', id: 30 },
			{ kind: 'dot_dot_eq', anon: true, symbolName: '..=', literalText: '..=', member: 'DotDotEq', id: 31 }
		] as never;
		const rules = { range: seq(choice(str('..'), str('..=')), sym('right')) };
		const build = (options: object) => {
			const nodeMap = nodeMapOf(rules, {});
			nodeMap.nodes.set('range', new AssembledBranch('range', rules.range as never, rules.range, { kindEntries }));
			const out = resolveRenderRules({ nodeMap, kindEntries: entries, options } as never, () => {}).seamed;
			const choice = membersOf(out.rules.range!)[0]!;
			return { edgeLiterals: seamPartOf(choice).edgeLiterals, arm: seamChoiceDefault(choice)?.arm, origin: seamChoiceDefault(choice)?.origin };
		};
		expect(build({ _: { '".."/before': preference('tight'), '"..="/before': preference('tight') } })).toEqual({ edgeLiterals: ['dot_dot', 'dot_dot_eq'], arm: 'tight', origin: 'cascade' });
		expect(build({ _: { '".."/before': preference('tight'), '"..="/before': preference('space') } }).origin).toBe('fallback');
		expect(build({ _: { '".."/before': preference('tight') } }).origin).toBe('fallback');
	});

	it('gives a kind edge over a slot\'s choice of tokens one arm site per token, and none when a literal stands alone', () => {
		const entries = [
			...(kindEntries as never as object[]),
			{ kind: 'dot_dot', anon: true, symbolName: '..', literalText: '..', member: 'DotDot', id: 30 },
			{ kind: 'dot_dot_eq', anon: true, symbolName: '..=', literalText: '..=', member: 'DotDotEq', id: 31 }
		] as never;
		const operators = { ...choice(str('..'), str('..=')), id: 'r1' } as never;
		const rules = { range: seq(operators, sym('right')), call: seq(str('('), sym('args')) };
		const nodeMap = nodeMapOf(rules, { r1: 'operator' });
		for (const kind of ['range', 'call'] as const) nodeMap.nodes.set(kind, new AssembledBranch(kind, rules[kind] as never, rules[kind], { kindEntries }));
		const out = resolveRenderRules({ nodeMap, kindEntries: entries, options: {} } as never, () => {}).seamed;
		const sites = spacingSitesOf(out, nodeMap);
		const arms = sites.filter((site) => site.edgeArm !== undefined);
		expect(arms.map((site) => [site.kind, site.address, site.edgeArm])).toEqual([
			['range', 'dot_dot_before', { kindId: 30 }],
			['range', 'dot_dot_eq_before', { kindId: 31 }]
		]);
		expect(sites.filter((site) => site.kindEdge === true).map((site) => [site.kind, site.address])).toEqual([
			['range', 'range_before'],
			['range', 'range_after'],
			['call', 'call_before'],
			['call', 'call_after']
		]);
		expect(arms.map((site) => site.defaultArm)).toEqual(sites.filter((site) => site.address === 'range_before').map((site) => site.defaultArm).flatMap((arm) => [arm, arm]));
		expect(sites.filter((site) => site.kind === 'call' && site.edgeArm !== undefined)).toEqual([]);
	});

	it('stamps an arm site with the kind id its token\'s text names, though the token\'s display name names no entry', () => {
		const entries = [
			...(kindEntries as never as object[]),
			{ kind: '__alignof___keyword', anon: true, symbolName: '__alignof__', literalText: '__alignof__', member: 'AlignofKeyword', id: 34 },
			{ kind: 'alignof_keyword', anon: true, symbolName: 'alignof', literalText: 'alignof', member: 'AlignofKeyword2', id: 35 }
		] as never;
		const operators = { ...choice(str('__alignof__'), str('alignof')), id: 'r1' } as never;
		const rules = { alignof: seq(operators, sym('type')) };
		const nodeMap = nodeMapOf(rules, { r1: 'operator' });
		nodeMap.nodes.set('alignof', new AssembledBranch('alignof', rules.alignof as never, rules.alignof, { kindEntries }));
		const out = resolveRenderRules({ nodeMap, kindEntries: entries, options: {} } as never, () => {}).seamed;
		const arms = spacingSitesOf(out, nodeMap).filter((site) => site.edgeArm !== undefined);
		expect(arms.map((site) => [site.address, site.edgeArm])).toEqual([
			['alignof___keyword_before', { kindId: 34 }],
			['alignof_keyword_before', { kindId: 35 }]
		]);
	});

	it('resolves each arm site\'s own default: a keyword arm is a word default, a punctuation arm the edge\'s fallback', () => {
		const entries = [
			...(kindEntries as never as object[]),
			{ kind: 'extends_keyword', anon: true, symbolName: 'extends', literalText: 'extends', member: 'ExtendsKeyword', id: 32 },
			{ kind: 'colon', anon: true, symbolName: ':', literalText: ':', member: 'Colon', id: 33 }
		] as never;
		const content = { ...choice(str('extends'), str(':')), id: 'r1' } as never;
		const rules = { constraint: seq(content, sym('type')) };
		const nodeMap = nodeMapOf(rules, { r1: 'content' });
		nodeMap.nodes.set('constraint', new AssembledBranch('constraint', rules.constraint as never, rules.constraint, { kindEntries }));
		nodeMap.nodes.set('extends_keyword', new AssembledKeyword('extends_keyword', str('extends') as never, { kindEntries }) as never);
		const out = resolveRenderRules({ nodeMap, kindEntries: entries, options: {} } as never, () => {}).seamed;
		const arm = (address: string) => {
			const site = spacingSitesOf(out, nodeMap).find((s) => s.address === address)!;
			return [site.defaultArm, site.origin];
		};
		expect(arm('extends_keyword_before')).toEqual(['space', 'word-default']);
		expect(arm('colon_before')).toEqual(['space', undefined]);
	});

	it('puts a list kind\'s edge seams around its flank wrapper, which stays a three-member seq', () => {
		const rules = { list: commaList() };
		const nodeMap = nodeMapOf(rules, { r1: 'items' });
		nodeMap.nodes.set('list', new AssembledBranch('list', rules.list as never, rules.list, { kindEntries }));
		const whitespaceText = new Map([['indent', INDENT_TEXT], ['dedent', DEDENT_TEXT]]);
		const config = { nodeMap, kindEntries, whitespaceText };
		const out = seamRenderRules(spaceRenderRules(config), config);
		const members = membersOf(out.rules.list!);
		expect(memberNames(out.rules.list!)).toEqual(['S(list_before)', 'SEQ', 'S(list_after)']);
		expect(flanksOf(members[1]!)?.start.fieldName).toBe('items_start');
		expect(spacingSitesOf(out, nodeMap).map((s) => s.address)).toEqual(['list_before', 'list_start', 'items_separator_space_before', 'items_separator_space_after', 'list_end', 'list_after']);
	});

	it('gives every seam the indentation arms when the grammar renders indentation, and walks each kind\'s depth in rule order', () => {
		const whitespaceText = new Map([['indent', INDENT_TEXT], ['dedent', DEDENT_TEXT]]);
		const arms = ['tight', 'space', 'newline', 'blankline', 'indent', 'dedent'];
		const rules = { arms: seq(sym('a'), sym('b')) };
		const nodeMap = nodeMapOf(rules, {});
		nodeMap.nodes.set('arms', new AssembledBranch('arms', rules.arms as never, rules.arms, { kindEntries }));
		const run = (config: object) => resolveRenderRules(config as never, () => {}).seamed;
		const paired = { nodeMap, kindEntries, whitespaceText, options: { arms: { before: preference('indent'), after: preference('dedent') } } };
		const out = run(paired);
		const [before, , , after] = membersOf(out.rules.arms!);
		expect(seamPartOf(before!)).toEqual({ fieldName: 'arms_before', spacing: { at: 'seam', token: 'arms', side: 'before' }, defaultArm: 'indent', arms });
		expect(seamPartOf(after!).defaultArm).toBe('dedent');
		const unpaired = { nodeMap, kindEntries, whitespaceText, options: { arms: { before: preference('indent') } } };
		expect(() => run(unpaired)).toThrow(/arms opens an indent it never dedents/);
		const call = seq(sym('x'), str('('), sym('y'), str(')'));
		const braces = (options: object) => ({ nodeMap: nodeMapOf({ call }, {}), kindEntries, whitespaceText, options });
		const tokens = braces({ call: { '"("/after': preference('indent'), '")"/before': preference('dedent') } });
		const sites = spacingSitesOf(run(tokens), tokens.nodeMap);
		expect(sites.map((s) => `${s.address}:${s.label}=${s.defaultArm}`)).toEqual(['lparen_before:lparen_before=space', 'lparen_after:lparen_after=indent', 'rparen_before:rparen_before=dedent']);
		expect(sites.every((s) => s.arms.length === arms.length)).toBe(true);
		const closesFirst = braces({ call: { '"("/before': preference('dedent'), '")"/before': preference('indent') } });
		expect(() => run(closesFirst)).toThrow(/call\.lparen_before dedents an indent it never opened/);
		const token = { nodeMap: nodeMapOf({ call: seq(sym('x'), str('(')) }, {}), kindEntries, options: { call: { '"("/before': preference('indent') } } };
		expect(() => run(token)).toThrow(/'lparen_before' on call is 'indent', not one of tight, space, newline/);
	});

	it('returns the rules untouched when the layout supertype is empty', () => {
		const rules = { call: seq(sym('x'), str('(')) };
		const config = { nodeMap: nodeMapOf(rules, {}, { whitespace: false }), kindEntries };
		expect(seamRenderRules(spaceRenderRules(config), config).rules).toBe(rules);
	});

	describe('beside a list that admits no extras', () => {
		const fragments = (list: object) => sym('fragment', { id: 'r8', multiplicity: 'array', fieldName: 'elements', ...list });
		const quoted = (list: object) => ({ string: seq(str('"'), fragments(list), str('"')) });
		const seamDefaults = (rules: Record<string, RenderRule>): Record<string, string> => {
			const nodeMap = nodeMapOf(rules, { r8: 'elements' });
			const config = { nodeMap, kindEntries };
			const sites = spacingSitesOf(seamRenderRules(spaceRenderRules(config), config), nodeMap);
			return Object.fromEntries(sites.filter((site) => site.spacing.at === 'seam').map((site) => [site.address, site.defaultArm]));
		};

		it('stamps the list with every rule id its slot holds', () => {
			const nodeMap = nodeMapOf(quoted({ immediate: true, absorbedIds: ['r9'] }), { r8: 'elements' });
			(nodeMap.slotByRuleId.get('string')!.get('r8') as unknown as { sourceRuleIds: string[] }).sourceRuleIds = ['r8', 'r9'];
			expect([...spaceRenderRules({ nodeMap, kindEntries }).noExtrasLists!].sort()).toEqual(['r8', 'r9']);
		});

		it('stamps no list at a repeated sequence, which writes no slot of its own', () => {
			const group = { ...seq(str('['), str(']')), id: 'r8', multiplicity: 'array', immediate: true } as unknown as RenderRule;
			const nodeMap = nodeMapOf({ dims: group }, { r8: 'annotations' });
			expect([...spaceRenderRules({ nodeMap, kindEntries }).noExtrasLists!]).toEqual([]);
		});

		it('stamps a list whose elements the join seams prove tight', () => {
			const nodeMap = nodeMapOf(quoted({ absorbedIds: ['r9'] }), { r8: 'elements' });
			const tight = new Map([['r9', new Set(['element'] as const)]]);
			expect([...spaceRenderRules({ nodeMap, kindEntries, tight }).noExtrasLists!]).toContain('r8');
		});

		it('does not stamp a list whose start alone the join seams prove tight', () => {
			const nodeMap = nodeMapOf(quoted({ absorbedIds: ['r9'] }), { r8: 'elements' });
			const tight = new Map([['r8', new Set(['before'] as const)]]);
			expect([...spaceRenderRules({ nodeMap, kindEntries, tight }).noExtrasLists!]).toEqual([]);
		});

		it('writes no seam on either side, so a rebuilt "" stays empty', () => {
			expect(seamDefaults(quoted({ immediate: true }))).toEqual({});
		});

		it('writes no seam where the list is the edge of a nested group', () => {
			expect(seamDefaults({ string: seq(seq(str('"'), fragments({ immediate: true })), str('"')) })).toEqual({});
		});

		it('keeps the default space beside a list whose gaps may hold extras', () => {
			expect(seamDefaults(quoted({}))).toEqual({ dquote_after: 'space', dquote_before: 'space' });
		});

		describe('a repeat of plain tokens', () => {
			const rules = { item: seq(str('fn'), sym('name', { id: 'r8', multiplicity: 'nonEmptyArray', fieldName: 'names' }), str(';')), name: sym('x', { tokenized: true }) };
			const spacedWith = (extrasRun: RegExp) => {
				const nodeMap = nodeMapOf(rules, { r8: 'names' }, { extrasRun });
				const config = { nodeMap, kindEntries };
				const spaced = spaceRenderRules(config);
				const sites = spacingSitesOf(seamRenderRules(spaced, config), nodeMap);
				return { stamped: [...spaced.noExtrasLists!], seams: sites.filter((site) => site.spacing.at === 'seam').map((site) => site.address).sort() };
			};

			it('keeps its seams where the extras hold a space', () => {
				expect(spacedWith(/\s/)).toEqual({ stamped: [], seams: ['fn_after', 'semi_before'] });
			});

			it('admits no extras where a space is content', () => {
				expect(spacedWith(/\r?\n/)).toEqual({ stamped: ['r8'], seams: [] });
			});
		});

		describe('a seam side that is a choice', () => {
			const others = sym('other', { id: 'r9', multiplicity: 'array', fieldName: 'others', immediate: true });
			const mixedIn = (arms: RenderRule): readonly object[] =>
				mixedSeamChoices(spaceRenderRules({ nodeMap: nodeMapOf({ string: seq(str('"'), arms, str('"')) }, { r8: 'elements', r9: 'others' }), kindEntries }));

			it('names the kind and side where a stamped list shares the choice with another arm', () => {
				expect(mixedIn(choice(fragments({ immediate: true }), str('x')))).toEqual([
					{ kind: 'string', side: 'before' },
					{ kind: 'string', side: 'after' }
				]);
			});

			it('names one reached through a nested group', () => {
				expect(mixedIn(seq(choice(fragments({ immediate: true }), str('x')), str('y')))).toEqual([
					{ kind: 'string', side: 'before' },
					{ kind: 'string', side: 'after' }
				]);
			});

			it('passes a choice whose arms are all stamped lists', () => {
				expect(mixedIn(choice(fragments({ immediate: true }), others))).toEqual([]);
			});

			it('passes a choice holding no stamped list', () => {
				expect(mixedIn(choice(fragments({}), str('x')))).toEqual([]);
			});
		});
	});
});

describe('joinsOutsideLists', () => {
	it('takes the rule ids of the lists out of both join arms and leaves the rest', () => {
		const joins = { ...NO_JOINS, joinsNext: new Set(['a', 'b']), joinsPrevious: new Set(['b', 'c']), pairs: ['{{'] } as never;
		const out = joinsOutsideLists(joins, new Set(['b']) as never);
		expect([...out.joinsNext]).toEqual(['a']);
		expect([...out.joinsPrevious]).toEqual(['c']);
		expect(out.pairs).toEqual(['{{']);
	});

	it('returns the joins it was given where there are no lists', () => {
		expect(joinsOutsideLists(NO_JOINS, undefined)).toBe(NO_JOINS);
	});
});

describe('a seated child edge', () => {
	const seat = (options?: object) => {
		const rules = {
			file: sym('stmt', { id: 'r9', multiplicity: 'array', fieldName: 'statements' }),
			solo: sym('attr', { id: 'r8', multiplicity: 'array', fieldName: 'only' }),
			attr: seq(str('#'), sym('a')),
			item: seq(str('fn'), sym('b'))
		};
		const nodeMap = nodeMapOf(rules, { r9: 'statements', r8: 'only' }, { slotKinds: { r9: ['attr', 'item'], r8: ['attr'] } });
		for (const kind of ['file', 'solo', 'attr', 'item'] as const) {
			nodeMap.nodes.set(kind, new AssembledBranch(kind, rules[kind] as never, rules[kind], { kindEntries }));
		}
		const config = { nodeMap, kindEntries, options } as never;
		return spacingSitesOf(resolveRenderRules(config, () => {}).seamed, nodeMap);
	};

	it('seats one per (slot, child kind) where a slot admits several', () => {
		const paths = seat()
			.filter((s) => s.seat !== undefined)
			.map((s) => formatPreferencePath(s.path!));
		expect(paths).toContain('(file)/statements:/(attr)/after');
		expect(paths).toContain('(file)/statements:/(item)/after');
	});

	it('seats the one child of a slot that admits a single kind', () => {
		const only = seat().filter((s) => s.seat !== undefined && s.slot === 'only');
		expect(only.map((s) => formatPreferencePath(s.path!))).toEqual(['(solo)/only:/(attr)/after']);
	});

	it('takes the arm the child edge already resolves to, so minting moves nothing', () => {
		const sites = seat({ attr: { after: preference('newline') } });
		const global = sites.find((s) => s.kind === 'attr' && s.address === 'attr_after')!;
		const seated = sites.find((s) => s.kind === 'file' && s.seat?.kind === 'attr')!;
		expect(global.defaultArm).toBe('newline');
		expect(seated.defaultArm).toBe('newline');
		expect(seated.label).toBe('attr_after');
		expect(seated.spacing).toEqual({ at: 'seam', token: 'attr', side: 'after' });
	});
});

describe('the options block reaches a site', () => {
	const braced = { block: seq(str('{'), sym('body')), body: seq(sym('x')) };
	const armOf = (out: { rules: Record<string, RenderRule> }, address: string): string | undefined =>
		spacingSitesOf(out as never, nodeMapOf(braced, {})).find((s) => s.address === address)?.defaultArm;
	const resolved = (extra: object = {}) => {
		const config = { nodeMap: nodeMapOf(braced, {}), kindEntries, ...extra } as never;
		return resolveRenderRules(config, () => {}).seamed;
	};

	it('leaves a site on its fallback when nothing declares it', () => {
		const out = resolved();
		expect(armOf(out, 'lbrace_after')).toBe('space');
	});

	it('a declaration under a kind sets that site', () => {
		const out = resolved({ options: { block: { '"{"/after': preference('newline') } } });
		expect(armOf(out, 'lbrace_after')).toBe('newline');
	});

	it('a binding to a virtual label sets every address bound to it', () => {
		const out = resolved({
			options: {
				indented: { before: preference('newline') },
				_labels: { 'block/"{"/after': 'indented/before' }
			}
		});
		expect(armOf(out, 'lbrace_after')).toBe('newline');
	});

	it('rejects a virtual label that shadows a kind the grammar has', () => {
		expect(() =>
			resolved({
				options: {
					body: { before: preference('newline') },
					_labels: { 'block/"{"/after': 'body/before' }
				}
			})
		).toThrow(/names the kind 'body'/);
	});

	it('passes over an address no render-rule site answers, which a later site may', () => {
		expect(() => resolved({ options: { block: { '"("/after': preference('newline') } } })).not.toThrow();
	});
});

describe('seamRenderRules, text leaves', () => {
	const spelled = (): RenderRule => seq(sym('head'), str('('), sym('tail'));
	const sitesOf = (rules: Record<string, RenderRule>, leaves: readonly string[]) => {
		const config = { nodeMap: nodeMapOf(rules, {}), kindEntries };
		for (const kind of leaves) config.nodeMap.nodes.set(kind, new AssembledPattern(kind, rules[kind]!, { kindEntries } as never));
		return spacingSitesOf(seamRenderRules(spaceRenderRules(config), config), config.nodeMap).map((site) => `${site.kind}.${site.slot}`);
	};

	it('takes a site at a token written between slots of a kind the model holds as a structure', () => {
		expect(sitesOf({ call: spelled() }, [])).toEqual(['call.lparen', 'call.lparen']);
	});

	it('takes no site inside a kind the model holds as a text leaf, whatever its rule spells', () => {
		expect(sitesOf({ number: spelled() }, ['number'])).toEqual([]);
	});

	it('still takes the sites of the kinds around a text leaf', () => {
		expect(sitesOf({ number: spelled(), call: spelled() }, ['number'])).toEqual(['call.lparen', 'call.lparen']);
	});
});
