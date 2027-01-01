import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { match, narrow } from '../primitives/narrow.ts';
import { transform } from '../transform/transform.ts';
import { refusalOf, verbCtxOf, type VerbCtx } from '../verbs/copy.ts';
import type { NarrowingOrigin } from '../verbs/effects.ts';
import type { LeadMatch } from '@semmetree/model/effects';
import { applyNarrow, applyNarrows, NO_POSITIONS, type NarrowDirection, type NarrowEntry } from '../verbs/narrow.ts';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';

const sym = (name: string) => ({ type: 'SYMBOL', name });
const groupRef = (name: string) => ({ ...sym(name), annotations: { symbolSource: 'group-lift' } });
const str = (value: string) => ({ type: 'STRING', value });
const field = (name: string, content: unknown) => ({ type: 'FIELD', name, content });
const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
const choice = (...members: unknown[]) => ({ type: 'CHOICE', members });
const repeat = (content: unknown) => ({ type: 'REPEAT', content });
const alias = (content: unknown, value: string) => ({ type: 'ALIAS', content, named: true, value });

const origin: NarrowingOrigin = { kind: 'narrow', owner: 'owner', path: 'x:' };

const grammar = (rules: Record<string, unknown> = {}) =>
	verbCtxOf({
		name: 'g',
		rules: {
			owner: field('x', sym('_choice')),
			_choice: choice(sym('a'), sym('b'), sym('c')),
			pair: seq(field('left', sym('_choice')), str(':'), field('right', sym('_choice'))),
			a: str('a'),
			b: str('b'),
			c: str('c'),
			...rules
		},
		supertypes: [],
		inline: []
	});

function narrowAt(ctx: VerbCtx, ref: unknown, admits: readonly LeadMatch[], direction: NarrowDirection, sites: ReadonlyMap<string, number> = new Map()): unknown {
	return applyNarrow({ ref, context: 'owner', origin, reach: new Set(), sites, positions: NO_POSITIONS }, admits, direction, ctx);
}

const refusal = (ctx: VerbCtx, apply: () => unknown) => {
	const refused = refusalOf(ctx, () => void apply());
	return refused === undefined ? undefined : [refused.code, refused.reason];
};

describe('narrow', () => {
	it('keeps only the admits at the site, copying the hidden rule it changes rather than changing it', () => {
		const ctx = grammar();
		expect(narrowAt(ctx, sym('_choice'), [match('a'), match('b')], 'keep')).toEqual(sym('_choice_owner'));
		expect(ctx.rules._choice_owner).toEqual(choice(sym('a'), sym('b')));
		expect(ctx.rules._choice).toEqual(choice(sym('a'), sym('b'), sym('c')));
		expect(ctx.effects).toEqual([expect.objectContaining({ kind: 'copy', copy: '_choice_owner', source: '_choice', context: 'owner', origin })]);
	});

	it('gives the one admitted arm itself, with no copy', () => {
		const ctx = grammar();
		expect(narrowAt(ctx, sym('_choice'), [match('a')], 'keep')).toEqual(sym('a'));
		expect(ctx.created).toEqual([]);
	});

	it('copies a visible kind narrowed within an admit, shown as the admit\'s as or as <kind>_<context>', () => {
		const ctx = grammar({ owner: field('x', choice(sym('pair'), sym('a'))) });
		expect(narrowAt(ctx, choice(sym('pair'), sym('a')), [match('pair', { left: [match('b')] })], 'keep')).toEqual(alias(sym('_pair_owner'), 'pair_owner'));
		expect(ctx.rules._pair_owner).toEqual(seq(field('left', sym('b')), str(':'), field('right', sym('_choice'))));
		expect(ctx.effects).toEqual([expect.objectContaining({ copy: '_pair_owner', source: 'pair', display: 'pair_owner', admitted: 'pair' })]);
		expect(narrowAt(grammar(), sym('pair'), [match('pair', { left: [match('b')] }, 'left_b')], 'keep')).toEqual(alias(sym('_pair_owner'), 'left_b'));
	});

	it('leaves the site no arm as no result, which the entry refuses in its own words', () => {
		expect(narrowAt(grammar(), sym('_choice'), [match('pair')], 'keep')).toBeUndefined();
		expect(narrowAt(grammar(), sym('a'), [match('a')], 'except')).toBeUndefined();
	});
});

describe('narrow.except', () => {
	it('narrows a hidden rule only this site reaches in place', () => {
		const ctx = grammar();
		expect(narrowAt(ctx, sym('_choice'), [match('a')], 'except', new Map([['_choice', 1]]))).toEqual(sym('_choice'));
		expect(ctx.rules._choice).toEqual(choice(sym('b'), sym('c')));
		expect(ctx.created).toEqual([]);
	});

	it('copies a hidden rule other rules also reach', () => {
		const ctx = grammar();
		expect(narrowAt(ctx, sym('_choice'), [match('a')], 'except', new Map([['_choice', 3]]))).toEqual(sym('_choice_owner'));
		expect(ctx.rules._choice_owner).toEqual(choice(sym('b'), sym('c')));
		expect(ctx.rules._choice).toEqual(choice(sym('a'), sym('b'), sym('c')));
	});

	it('narrows a visible kind within an admit in place, everywhere the kind appears', () => {
		const ctx = grammar({ _choice: choice(sym('a'), sym('b')), owner: field('x', sym('pair')) });
		expect(narrowAt(ctx, sym('pair'), [match('pair', { right: [match('a')] })], 'except', new Map([['_choice', 1]]))).toEqual(sym('pair'));
		expect(ctx.rules.pair).toEqual(seq(field('left', sym('_choice')), str(':'), field('right', sym('b'))));
	});
});

describe('a choice narrowed to the one arm enrich lifted out of it', () => {
	const body = seq(field('name', sym('b')), str(':'), field('type', sym('c')));
	const lifted = { ...sym('owner_arm'), annotations: { symbolSource: 'group-lift', variant: 'arm', variantOf: 'owner', definedBy: 'enrich' } };
	const lifting = () => grammar({ owner: seq(str('['), choice(lifted, sym('a')), str(']')), owner_arm: { ...body, annotations: { hoisted: true } } });

	it('holds the body itself, since a lift tells apart arms and no other is left', () => {
		const ctx = lifting();
		expect(narrowAt(ctx, choice(lifted, sym('a')), [match('a')], 'except')).toEqual(body);
		expect(ctx.created).toEqual([]);
	});

	it('keeps the lifted arm while another arm is left, and an arm that is a kind of its own', () => {
		expect(narrowAt(lifting(), choice(lifted, sym('a'), sym('b')), [match('a')], 'except')).toEqual(choice(lifted, sym('b')));
		expect(narrowAt(lifting(), choice(sym('b'), sym('a')), [match('a')], 'except')).toEqual(sym('b'));
	});
});

describe('narrow through a supertype', () => {
	const prec = (value: number, content: unknown) => ({ type: 'PREC', value, content });
	const SUPER = choice(sym('a'), sym('b'), sym('_inner'), sym('_hidden'));
	const supertyped = (rules: Record<string, unknown> = {}) =>
		verbCtxOf({
			name: 'g',
			rules: {
				owner: field('x', sym('_super')),
				_super: SUPER,
				_inner: choice(sym('c'), sym('d')),
				_hidden: choice(sym('e'), alias(str('_'), 'wildcard')),
				a: str('a'),
				b: str('b'),
				c: str('c'),
				d: str('d'),
				e: str('e'),
				...rules
			},
			supertypes: ['_super', '_inner'],
			inline: []
		});
	const stamped = <T extends object>(node: T) => ({ ...node, annotations: { placement: { ownerKind: 'owner', entry: "narrow 'owner' at 'x:'", supertype: '_super' } } });
	const untouched = (ctx: VerbCtx) => {
		expect(ctx.rules._super).toEqual(SUPER);
		expect(ctx.rules._inner).toEqual(choice(sym('c'), sym('d')));
		expect(ctx.rules._hidden).toEqual(choice(sym('e'), alias(str('_'), 'wildcard')));
		expect(ctx.created).toEqual([]);
		expect(ctx.effects).toEqual([]);
	};

	it('places the narrowed body at the site, changing no rule and minting none', () => {
		const ctx = supertyped();
		expect(narrowAt(ctx, sym('_super'), [match('a'), match('b')], 'keep')).toEqual(choice(sym('a'), sym('b')));
		untouched(ctx);
	});

	it('leaves a supertype kept whole a reference, at the site and as a member', () => {
		const ctx = supertyped();
		expect(narrowAt(ctx, sym('_super'), [match('a'), match('b'), match('c'), match('d'), match('e'), match('wildcard')], 'keep')).toEqual(sym('_super'));
		expect(narrowAt(ctx, sym('_super'), [match('a'), match('c'), match('d')], 'keep')).toEqual(choice(sym('a'), sym('_inner')));
		untouched(ctx);
	});

	it('drops a member supertype it excludes whole, and flattens one it narrows into the one choice', () => {
		const ctx = supertyped();
		expect(narrowAt(ctx, sym('_super'), [match('c'), match('d')], 'except')).toEqual(choice(sym('a'), sym('b'), sym('_hidden')));
		expect(narrowAt(ctx, sym('_super'), [match('a'), match('c')], 'keep')).toEqual(choice(sym('a'), sym('c')));
		untouched(ctx);
	});

	it('places a hidden rule it holds, partly admitted, as its narrowed body, with the wrappers inside unchanged', () => {
		const ctx = supertyped();
		expect(narrowAt(ctx, sym('_super'), [match('e'), match('wildcard')], 'keep')).toEqual(sym('_hidden'));
		expect(narrowAt(ctx, sym('_super'), [match('a'), match('wildcard')], 'keep')).toEqual(choice(sym('a'), stamped(alias(str('_'), 'wildcard'))));
		expect(narrowAt(ctx, sym('_super'), [match('wildcard')], 'except')).toEqual(choice(sym('a'), sym('b'), sym('_inner'), sym('e')));
		untouched(ctx);
	});

	it('keeps the result inside the precedence around the reference', () => {
		const ctx = supertyped();
		expect(narrowAt(ctx, prec(2, sym('_super')), [match('a'), match('b')], 'keep')).toEqual(prec(2, choice(sym('a'), sym('b'))));
		untouched(ctx);
	});

	it('takes the same branch for narrow.except', () => {
		const ctx = supertyped();
		expect(narrowAt(ctx, sym('_super'), [match('a'), match('c')], 'except', new Map([['_super', 1], ['_inner', 1]]))).toEqual(
			choice(sym('b'), sym('d'), sym('_hidden'))
		);
		untouched(ctx);
	});

	it('refuses an admit narrowed within through it, a recursion, and its other refusals, naming the supertype', () => {
		const ctx = supertyped({ pair: seq(field('left', sym('a')), str(':'), field('right', sym('b'))), _super: choice(sym('a'), sym('pair'), sym('_loop')), _loop: choice(sym('b'), sym('_loop')) });
		expect(refusal(ctx, () => narrowAt(ctx, sym('_super'), [match('pair', { left: [match('a')] })], 'keep'))).toEqual([
			'narrow-invalid',
			"'pair' narrows within an admit, which would copy it, through the supertype '_super'"
		]);
		expect(refusal(ctx, () => narrowAt(ctx, sym('_super'), [match('b')], 'keep'))).toEqual(['narrow-invalid', "'_loop' holds itself, through the supertype '_super'"]);
		expect(refusal(ctx, () => narrowAt(ctx, sym('_super'), [match('a'), match('a')], 'keep'))).toEqual(['narrow-invalid', "it admits 'a' twice, through the supertype '_super'"]);
	});

	it('keeps the precedence of a choice narrowed to one arm', () => {
		const ctx = supertyped();
		expect(narrowAt(ctx, prec(3, choice(sym('a'), sym('b'))), [match('a')], 'keep')).toEqual(prec(3, sym('a')));
	});

	const PLACED_ONLY = 'and a placed body holds only choices, strings, symbols and aliases of them';
	const refusedArm = (ctx: VerbCtx, held: string, rule = '_super', admits: readonly LeadMatch[] = [match('b')]) => {
		expect(refusal(ctx, () => narrowAt(ctx, sym('_super'), admits, 'except'))).toEqual([
			'narrow-invalid',
			`'${rule}' holds ${held}, ${PLACED_ONLY}, through the supertype '_super'`
		]);
		expect(ctx.created).toEqual([]);
		expect(ctx.effects).toEqual([]);
	};

	it('places a body of choices, blanks, strings, symbols and aliases of a string or a symbol', () => {
		const ctx = supertyped({ _super: choice(sym('a'), sym('b'), str('k'), { type: 'BLANK' }, alias(sym('c'), 'x'), alias(str('_'), 'wildcard')) });
		expect(narrowAt(ctx, sym('_super'), [match('b')], 'except')).toEqual(choice(sym('a'), stamped(str('k')), { type: 'BLANK' }, stamped(alias(sym('c'), 'x')), stamped(alias(str('_'), 'wildcard'))));
	});

	it('refuses to place a body holding anything else, naming it', () => {
		const wrapped = (type: string, value: number | string, content: unknown) => ({ type, value, content });
		const cases: [unknown, string][] = [
			[field('f', sym('c')), "field('f')"],
			[{ type: 'PATTERN', value: '[a-z]+' }, '/[a-z]+/'],
			[{ type: 'TOKEN', content: str('c') }, 'token(…)'],
			[{ type: 'IMMEDIATE_TOKEN', content: str('c') }, 'token.immediate(…)'],
			[prec(1, sym('c')), 'prec(1)'],
			[wrapped('PREC_LEFT', 'call', sym('c')), "prec.left('call')"],
			[wrapped('PREC_RIGHT', 2, sym('c')), 'prec.right(2)'],
			[wrapped('PREC_DYNAMIC', -1, sym('c')), 'prec.dynamic(-1)'],
			[seq(sym('c'), str(';')), 'seq(…)'],
			[repeat(sym('c')), 'repeat(…)'],
			[{ type: 'REPEAT1', content: sym('c') }, 'repeat1(…)'],
			[alias(seq(sym('c'), str(';')), 'x'), "alias(seq(…), 'x')"]
		];
		for (const [arm, held] of cases) refusedArm(supertyped({ _super: choice(sym('a'), sym('b'), arm) }), held);
		refusedArm(supertyped({ _super: prec(3, choice(sym('a'), sym('b'))) }), 'prec(3)');
		refusedArm(supertyped({ _super: choice(sym('a'), sym('b'), sym('_inner')), _inner: choice(sym('c'), field('f', sym('d'))) }), "field('f')", '_inner', [match('b'), match('c')]);
	});

	it('refuses to place a symbol of an inline rule, including one a copy enlisted before the narrowing', () => {
		const inlined = (rules: Record<string, unknown>) => verbCtxOf({ name: 'g', rules: { ...supertyped().rules, _i: prec(2, sym('e')), ...rules }, supertypes: ['_super'], inline: ['_i'] });
		refusedArm(inlined({ _super: choice(sym('a'), sym('b'), sym('_i')) }), "the inline rule '_i'");
		refusedArm(inlined({ _super: choice(sym('a'), sym('b'), alias(sym('_i'), 'x')) }), "the inline rule '_i'");
		const copied = inlined({ _super: choice(sym('a'), sym('b'), sym('_i_owner')), _i_owner: prec(2, sym('e')) });
		copied.lists.enlist('_i', '_i_owner');
		refusedArm(copied, "the inline rule '_i_owner'");
	});

	it('refuses a placement that would drop the field around the site', () => {
		const ctx = supertyped({ owner: field('outer', sym('_super')), _super: choice(field('inner', sym('a')), sym('b')) });
		applyNarrows([entry('owner', 'outer:', 'except', match('b'))], ctx);
		expect(diagnosticsOf(ctx)).toEqual([['narrow-invalid', expect.stringContaining(`'_super' holds field('inner'), ${PLACED_ONLY}, through the supertype '_super'`)]]);
		expect(ctx.rules.owner).toEqual(field('outer', sym('_super')));
	});

	it('stamps each placed string and alias with the entry that placed it, leaving the rules it came from unstamped', () => {
		const ctx = supertyped({ _super: choice(sym('a'), sym('b'), str('k'), sym('_hidden')) });
		expect(narrowAt(ctx, sym('_super'), [match('b'), match('e')], 'except')).toEqual(choice(sym('a'), stamped(str('k')), stamped(alias(str('_'), 'wildcard'))));
		expect(ctx.rules._super).toEqual(choice(sym('a'), sym('b'), str('k'), sym('_hidden')));
		expect(ctx.rules._hidden).toEqual(choice(sym('e'), alias(str('_'), 'wildcard')));
	});

	it('refuses a placement that would move a pattern ahead of another site in token order', () => {
		refusedArm(supertyped({ _super: choice(alias({ type: 'PATTERN', value: '[a-z]+' }, 'a'), sym('b')) }), "alias(/[a-z]+/, 'a')");
	});

	it('places a supertype whose name reads visible, unless the admits name it', () => {
		const ctx = supertyped({ owner: field('x', sym('expr')), expr: choice(sym('a'), sym('b')) });
		const declared = verbCtxOf({ name: 'g', rules: { ...ctx.rules }, supertypes: ['_super', '_inner', 'expr'], inline: [] });
		expect(narrowAt(declared, sym('expr'), [match('a')], 'keep')).toEqual(sym('a'));
		expect(narrowAt(declared, sym('expr'), [match('a')], 'except')).toEqual(sym('b'));
		expect(narrowAt(declared, sym('expr'), [match('expr')], 'keep')).toEqual(sym('expr'));
		expect(declared.rules.expr).toEqual(choice(sym('a'), sym('b')));
	});

	it('keeps a supertype the admits name, whatever its name, as a reference, and drops one they exclude', () => {
		const ctx = supertyped();
		expect(narrowAt(ctx, sym('_super'), [match('_super')], 'keep')).toEqual(sym('_super'));
		expect(narrowAt(ctx, sym('_super'), [match('_super')], 'except')).toBeUndefined();
		expect(narrowAt(ctx, sym('_super'), [match('a'), match('_inner')], 'keep')).toEqual(choice(sym('a'), sym('_inner')));
		expect(narrowAt(ctx, sym('_super'), [match('_inner')], 'except')).toEqual(choice(sym('a'), sym('b'), sym('_hidden')));
		untouched(ctx);
	});

	it('finds the unfielded child of a kind narrowed within by a supertype it admits', () => {
		const KIND = seq(choice(sym('e'), { type: 'BLANK' }), choice(sym('a'), sym('_super')));
		const except = supertyped({ k: KIND });
		expect(narrowAt(except, sym('k'), [match('k', [match('_super')])], 'except')).toEqual(sym('k'));
		expect(except.rules.k).toEqual(seq(choice(sym('e'), { type: 'BLANK' }), sym('a')));
		const keep = supertyped({ k: KIND });
		expect(narrowAt(keep, sym('k'), [match('k', [match('_super')])], 'keep')).toEqual(alias(sym('_k_owner'), 'k_owner'));
		expect([keep.rules._k_owner, keep.rules.k]).toEqual([seq(choice(sym('e'), { type: 'BLANK' }), sym('_super')), KIND]);
	});

	it('refuses a within on a supertype, whatever its name', () => {
		const ctx = supertyped({ owner: field('x', sym('expr')), expr: choice(sym('a'), sym('b')) });
		const declared = verbCtxOf({ name: 'g', rules: { ...ctx.rules }, supertypes: ['_super', '_inner', 'expr'], inline: [] });
		expect(refusal(declared, () => narrowAt(declared, sym('_super'), [match('_super', [match('a')])], 'keep'))).toEqual([
			'narrow-invalid',
			"'_super' is a supertype, which a narrowing keeps or excludes only whole"
		]);
		expect(refusal(declared, () => narrowAt(declared, sym('expr'), [match('expr', [match('a')])], 'except'))).toEqual([
			'narrow-invalid',
			"'expr' is a supertype, which a narrowing keeps or excludes only whole"
		]);
		expect([declared.rules._super, declared.rules.expr, declared.created]).toEqual([SUPER, choice(sym('a'), sym('b')), []]);
	});

});

describe("narrow's refusals", () => {
	it('an admit naming a kind twice', () => {
		const ctx = grammar();
		expect(refusal(ctx, () => narrowAt(ctx, sym('_choice'), [match('a'), match('a')], 'keep'))).toEqual(['narrow-invalid', "it admits 'a' twice"]);
	});

	it('a field it reaches into left with no arm', () => {
		const ctx = grammar();
		expect(refusal(ctx, () => narrowAt(ctx, sym('pair'), [match('pair', { left: [match('missing')] })], 'keep'))).toEqual([
			'narrow-invalid',
			"it leaves field 'left' of 'pair' empty"
		]);
	});

	it('a within naming no position, several, or one under a repeat', () => {
		const ctx = grammar({ listed: repeat(field('item', sym('_choice'))), twice: seq(sym('_choice'), str(':'), sym('_choice')) });
		expect(refusal(ctx, () => narrowAt(ctx, sym('pair'), [match('pair', { middle: [match('a')] })], 'keep'))).toEqual([
			'narrow-invalid',
			"the restriction of field 'middle' names no position in 'pair'"
		]);
		expect(refusal(ctx, () => narrowAt(ctx, sym('twice'), [match('twice', [match('a')])], 'keep'))).toEqual([
			'narrow-invalid',
			"the restriction of an unfielded child names 2 positions in 'twice'"
		]);
		expect(refusal(ctx, () => narrowAt(ctx, sym('listed'), [match('listed', { item: [match('a')] })], 'keep'))).toEqual([
			'narrow-invalid',
			"the restriction of field 'item' sits under a repeat in 'listed'"
		]);
	});

	it('an admitted kind where the narrowing cannot divide it', () => {
		const ctx = grammar({ _wrapped: seq(str('('), sym('a'), str(')')) });
		expect(refusal(ctx, () => narrowAt(ctx, choice(sym('_wrapped'), sym('b')), [match('a')], 'keep'))).toEqual(['narrow-invalid', "'a' sits where the split cannot divide it"]);
	});

	it('a kind admitted within that has no rule', () => {
		const ctx = grammar();
		expect(refusal(ctx, () => narrowAt(ctx, alias(str('&'), 'amp'), [match('amp', [match('a')])], 'keep'))).toEqual(['narrow-invalid', "'amp' has no rule to narrow"]);
	});

	it('a rule an earlier narrowing reached, changed in place, is edit-site-conflict', () => {
		const ctx = grammar();
		ctx.reached.set('_choice', { kind: 'lead', list: 'rows', item: 'item', field: 'receiver', admits: [] });
		expect(refusal(ctx, () => narrowAt(ctx, sym('_choice'), [match('a')], 'except', new Map([['_choice', 1]])))).toEqual([
			'edit-site-conflict',
			"'_choice' narrows in place, but the lead on 'rows' holds it in its item"
		]);
		expect(ctx.rules._choice).toEqual(choice(sym('a'), sym('b'), sym('c')));
	});
});

const entry = (owner: string, path: string, direction: NarrowDirection, ...admits: LeadMatch[]): NarrowEntry => ({ owner, path, direction, admits });

const diagnosticsOf = (ctx: VerbCtx) => ctx.diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.message]);

describe('the narrow entry', () => {
	beforeAll(() => installFakeDsl());
	afterAll(() => restoreFakeDsl());

	it("narrows the member its path names, copying in the context of the entry's kind", () => {
		const ctx = grammar();
		applyNarrows([entry('owner', 'x:', 'keep', match('a'), match('b'))], ctx);
		expect(ctx.diagnostics).toEqual([]);
		expect(ctx.rules.owner).toEqual(field('x', sym('_choice_owner')));
		expect(ctx.rules._choice_owner).toEqual(choice(sym('a'), sym('b')));
		expect(ctx.effects).toEqual([
			expect.objectContaining({ kind: 'copy', copy: '_choice_owner', source: '_choice', context: 'owner', origin: { kind: 'narrow', owner: 'owner', path: 'x:' } })
		]);
	});

	it('places a supertype at its site narrowed, keeping the field, and refuses through it naming the supertype', () => {
		const supertyped = () =>
			verbCtxOf({
				name: 'g',
				rules: { owner: seq(str('('), field('x', sym('_super')), str(')')), _super: choice(sym('a'), sym('b'), sym('c')), a: str('a'), b: str('b'), c: str('c') },
				supertypes: ['_super'],
				inline: []
			});
		const ctx = supertyped();
		applyNarrows([entry('owner', 'x:', 'keep', match('a'), match('c'))], ctx);
		expect(ctx.diagnostics).toEqual([]);
		expect(ctx.rules.owner).toEqual(seq(str('('), field('x', choice(sym('a'), sym('c'))), str(')')));
		expect([ctx.rules._super, ctx.created, ctx.effects]).toEqual([choice(sym('a'), sym('b'), sym('c')), [], []]);
		const except = supertyped();
		applyNarrows([entry('owner', 'x:', 'except', match('b'))], except);
		expect(except.rules.owner).toEqual(seq(str('('), field('x', choice(sym('a'), sym('c'))), str(')')));
		const refused = supertyped();
		applyNarrows([entry('owner', 'x:', 'keep', match('a'), match('a'))], refused);
		expect(diagnosticsOf(refused)).toEqual([['narrow-invalid', expect.stringContaining("it admits 'a' twice, through the supertype '_super'")]]);
		expect(refused.rules.owner).toEqual(seq(str('('), field('x', sym('_super')), str(')')));
	});

	it('narrows except in place where its site alone reaches the rule, and copies the rule otherwise', () => {
		const alone = grammar({ pair: seq(field('left', sym('a')), str(':'), field('right', sym('b'))) });
		applyNarrows([entry('owner', 'x:', 'except', match('a'))], alone);
		expect([alone.rules.owner, alone.rules._choice]).toEqual([field('x', sym('_choice')), choice(sym('b'), sym('c'))]);
		const shared = grammar();
		applyNarrows([entry('owner', 'x:', 'except', match('a'))], shared);
		expect([shared.rules.owner, shared.rules._choice, shared.rules._choice_owner]).toEqual([
			field('x', sym('_choice_owner')),
			choice(sym('a'), sym('b'), sym('c')),
			choice(sym('b'), sym('c'))
		]);
	});

	it('refuses a narrow naming the blank arm of an optional, and a wildcard leaves the blank', () => {
		const optional = () => grammar({ owner: seq(str('('), field('payload', choice(choice(sym('a'), sym('b')), { type: 'BLANK' })), str(')')) });
		const indexed = optional();
		const before = structuredClone(indexed.rules);
		applyNarrows([entry('owner', 'payload:/-1', 'except', match('a'))], indexed);
		expect(diagnosticsOf(indexed)).toEqual([['edit-site-missing', "narrow 'owner' at 'payload:/-1': the path names no member of 'owner'"]]);
		expect(indexed.rules).toEqual(before);
		const wildcard = optional();
		applyNarrows([entry('owner', 'payload:/_', 'except', match('a'))], wildcard);
		expect(diagnosticsOf(wildcard)).toEqual([]);
		expect(JSON.stringify(wildcard.rules.owner)).not.toContain('"name":"a"');
		expect(JSON.stringify(wildcard.rules.owner)).toContain('{"type":"BLANK"}');
	});

	it('narrows inside an enrich group lift its path passes through', () => {
		const ctx = grammar({ owner: seq(str('('), groupRef('_owner_group'), str(')')), _owner_group: field('x', sym('_choice')) });
		applyNarrows([entry('owner', '1/x:', 'keep', match('c'))], ctx);
		expect(ctx.diagnostics).toEqual([]);
		expect([ctx.rules.owner, ctx.rules._owner_group]).toEqual([seq(str('('), groupRef('_owner_group'), str(')')), field('x', sym('c'))]);
	});

	it('refuses, leaving no trace, a path that names no member and a narrowing that leaves the site no arm', () => {
		const ctx = grammar();
		const before = structuredClone(ctx.rules);
		applyNarrows([entry('owner', '(missing)', 'keep', match('a')), entry('owner', 'x:', 'keep', match('pair'))], ctx);
		expect(diagnosticsOf(ctx)).toEqual([
			['edit-site-missing', "narrow 'owner' at '(missing)': the path names no member of 'owner'"],
			['narrow-invalid', "narrow 'owner' at 'x:': it leaves the site no arm"]
		]);
		expect(ctx.rules).toEqual(before);
		expect([ctx.effects, ctx.created]).toEqual([[], []]);
	});

	it('refuses a visible kind narrowed in place at several positions of the site', () => {
		const ctx = grammar({ owner: field('x', choice(sym('pair'), choice(sym('a'), sym('pair')))) });
		applyNarrows([entry('owner', 'x:', 'except', match('pair', { left: [match('a')] }))], ctx);
		expect(diagnosticsOf(ctx)).toEqual([['narrow-invalid', "narrow 'owner' at 'x:': 'pair' narrows in place, but the site holds it at 2 positions (in the site)"]]);
	});

	it('is edit-site-conflict when it narrows in place a rule an earlier narrow entry reached', () => {
		const ctx = grammar({
			owner: field('x', sym('_outer')),
			_outer: choice(sym('_choice'), sym('d')),
			d: str('d'),
			pair: seq(field('left', sym('a')), str(':'), field('right', sym('b')))
		});
		applyNarrows([entry('owner', 'x:', 'keep', match('a'), match('d')), entry('_outer', '0', 'except', match('b'))], ctx);
		expect(diagnosticsOf(ctx)).toEqual([
			['edit-site-conflict', "narrow '_outer' at '0': '_choice' narrows in place, but the narrow on 'owner' at 'x:' holds it at its site"]
		]);
		expect(ctx.rules._choice).toEqual(choice(sym('a'), sym('b'), sym('c')));
	});

	it('applies only in a layer pass', () => {
		expect(() => transform(field('x', sym('_choice')) as never, { 'x:': narrow(match('a')) })).toThrow(
			"narrow at 'x:': a narrow entry applies in a layer pass, as an edits entry"
		);
	});
});
