import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateSemmetreeGrammar, writeSemmetreeGrammarPackage, type FixtureLayers } from '../../__tests__/helpers/semmetree-grammar.ts';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';
import { GRAMMAR_ENTRY } from '@semmetree/model/grammars';
import { EMPTY_CONFLICT_RESOLUTIONS } from '../conflict-resolutions.ts';
import { evaluate } from '../evaluate.ts';

const FACTORED = "source: () => choice(choice('a', choice()), optional('b'))";
const LIFTED = "source: ($) => choice(seq('a', choice($.id, choice())), seq('b', $.id)), id: () => /[a-z]+/";
const FACTORED_IN_SEQ = "source: ($) => seq('(', choice(choice($.a, choice()), optional($.b)), ')'), a: () => /[a-z]+/, b: () => /[0-9]+/";
const SHARED_TOKEN = "source: ($) => seq($.a, $._a), a: () => seq('(', token(seq('[', choice(choice('x', choice()), choice(seq('y', 'z'), choice())), ']')), ')'), _a: () => seq('{', token(seq('[', optional(optional(choice('x', seq('y', 'z')))), ']')), '}')";
const SHARED_TOKEN_SECOND = "source: ($) => seq($._a, $.a), _a: () => seq('{', token(seq('[', optional(optional(choice('x', seq('y', 'z')))), ']')), '}'), a: () => seq('(', token(seq('[', choice(choice('x', choice()), choice(seq('y', 'z'), choice())), ']')), ')')";
const INLINE_TOKEN = "source: () => seq('(', token(seq('[', choice('x', choice()), ']')), ')')";
const SHARED_IN_RULE = "source: ($) => $._body, _body: () => seq(token(seq('a', choice(choice('b', choice()), optional('c')))), token(seq('a', optional(choice('b', 'c')))))";
const UNREACHED_LIFT = "source: ($) => repeat($.id), root: ($) => choice(seq('a', choice($.id, choice())), seq('b', $.id)), id: () => /[a-z]+/";

async function emptyChoices(rules: string, layers: FixtureLayers = {}): Promise<[string, string][]> {
	const dir = mkdtempSync(resolve(tmpdir(), 'semmetree-empty-choice-'));
	const base = resolve(dir, 'base.js');
	writeFileSync(base, `module.exports = grammar({ name: "probe", extras: () => [], rules: { ${rules} } });\n`, 'utf8');
	try {
		const raw = await evaluateSemmetreeGrammar(base, 'probe', '', undefined, layers);
		return (raw.emptyChoices ?? []).map(({ ownerKind, path }): [string, string] => [ownerKind, path]);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

async function emptyChoicesUnder(rules: string, config: string): Promise<[string, string][]> {
	const dir = mkdtempSync(resolve(tmpdir(), 'semmetree-empty-choice-'));
	const dsl = (file: string) => JSON.stringify(resolve(__dirname, '..', file));
	try {
		const base = join(dir, 'base.js');
		writeFileSync(base, `module.exports = grammar({ name: "probe", extras: () => [], rules: { ${rules} } });\n`, 'utf8');
		writeSemmetreeGrammarPackage(dir, base, 'probe', '', EMPTY_CONFLICT_RESOLUTIONS);
		writeFileSync(
			join(dir, 'layer2.ts'),
			`import below from './${GRAMMAR_ENTRY}';\nimport { enrich, wire } from ${dsl('index.ts')};\nimport { match, narrow, rename, variant } from ${dsl('dsl-authoring.ts')};\nexport default grammar(enrich(below), wire({ ${config} }));\n`
		);
		const raw = await evaluate(join(dir, 'layer2.ts'), NO_FILE_TYPES);
		return (raw.emptyChoices ?? []).map(({ ownerKind, path }): [string, string] => [ownerKind, path]);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe('an empty choice is refused where the pass that drops it finds it, and otherwise where the final rules hold it', () => {
	it.each([
		[
			'inside a choice arm the shared-optional factoring reads as an optional',
			"source: ($) => seq('(', choice(choice($.a, choice()), optional($.b)), ')'), a: () => /[a-z]+/, b: () => /[0-9]+/",
			{},
			[['source', 'members.1']]
		],
		[
			'as the sibling of arms an edit names as variants',
			"source: ($) => seq('(', choice($.a, $.b, choice()), ')'), a: () => 'a', b: () => 'b'",
			{ bindings: "edits: { source: { '1/0': variant('a'), '1/1': variant('b'), '1/2': variant('none') } }" },
			[['source', 'members.2']]
		],
		[
			'inside a choice arm the shared-optional factoring reads as an optional, under arms an edit names as variants',
			FACTORED_IN_SEQ,
			{ bindings: "edits: { source: { '1/0/0': variant('a'), '1/0/1': variant('b') } }" },
			[['source', '']]
		],
		[
			'inside a choice arm the shared-optional factoring reads as an optional, under the factored arms an edit names as variants',
			FACTORED_IN_SEQ,
			{ bindings: "edits: { source: { '1/0': variant('with'), '1/1': variant('none') } }" },
			[['source', '']]
		],
		[
			'inside a choice arm the shared-optional factoring reads as an optional, under a field whose arms an edit names as variants',
			"source: ($) => seq('(', field('v', choice(choice($.a, choice()), optional($.b))), ')'), a: () => 'a', b: () => 'b'",
			{ bindings: "edits: { source: { 'v:/0': variant('with'), 'v:/1': variant('none') } }" },
			[['source', '']]
		],
		[
			'inside one of two inline tokens the shared-optional factoring makes spell the same token',
			"source: () => seq(token(seq('[', choice(choice('x', choice()), optional('y')), ']')), token(seq('[', optional(choice('x', 'y')), ']')))",
			{},
			[['source', 'members.0']]
		],
		[
			'as an arm of a token choice the token-form hoist splits',
			"source: ($) => repeat($.text), text: () => token(seq('[', choice('x', seq('y', 'z'), choice()), ']'))",
			{},
			[['text', '']]
		],
		[
			'inside the arms of a token choice that factoring reads as optionals',
			"source: ($) => repeat($.text), text: () => token(seq('[', choice(choice('x', choice()), choice(seq('y', 'z'), choice())), ']'))",
			{},
			[['text', ''], ['text', '']]
		],
		[
			'inside an inline token whose owner shares its name with a rule spelling the same token another way',
			SHARED_TOKEN,
			{},
			[['a', 'members.1/content'], ['a', 'members.1/content']]
		],
		[
			'inside an inline token whose owner shares its name with a rule spelling the same token another way, minted second',
			SHARED_TOKEN_SECOND,
			{},
			[['a', 'members.1/content'], ['a', 'members.1/content']]
		],
		[
			'in a rule the start rule does not reach',
			UNREACHED_LIFT,
			{},
			[['root_arm', '']]
		],
		[
			'in a hidden rule the start rule does not reach, as written',
			"source: () => /x/, _unused: () => seq('a', choice())",
			{},
			[['_unused', 'members.1']]
		],
		[
			'in a hidden rule the start rule does not reach, inside a choice arm the shared-optional factoring reads as an optional',
			"source: () => /x/, _unused: () => choice(choice('a', choice()), optional('b'))",
			{},
			[['_unused', '']]
		],
		[
			'inside the optional whose content arms an edit names as variants, where the shared-optional factoring reads a choice arm as an optional',
			"source: ($) => seq('(', optional(choice(choice($.a, choice()), optional($.b))), ')'), a: () => /[a-z]+/, b: () => /[0-9]+/",
			{ bindings: "edits: { source: { '1/0/0': variant('a'), '1/0/1': variant('b') } }" },
			[['source', '']]
		],
		[
			'as an arm an edit names as a variant inside an arm enrich lifts',
			"source: ($) => choice(seq('a', choice($.id, choice())), seq('b', $.id)), id: () => /[a-z]+/",
			{ bindings: "edits: { source: { '0/1/0': variant('id'), '0/1/1': variant('none') } }" },
			[['source', 'members.1']]
		],
		[
			'as an arm an edit names as a variant inside an arm enrich lifts from a rule under a precedence',
			"source: ($) => prec(1, choice(seq('a', choice($.id, choice())), seq('b', $.id))), id: () => /[a-z]+/",
			{ bindings: "edits: { source: { '0/1/0': variant('id'), '0/1/1': variant('none') } }" },
			[['source', 'content/members.1']]
		],
		[
			'in each of three arms enrich lifts, two of which an edit names variants inside',
			"source: ($) => prec(1, choice(seq('a', choice($.id, choice())), seq('b', choice($.id, choice())), seq('c', choice($.id, choice())))), id: () => /[a-z]+/",
			{ bindings: "edits: { source: { '0/1/0': variant('a_id'), '0/1/1': variant('a_none'), '2/1/0': variant('c_id'), '2/1/1': variant('c_none') } }" },
			[['source', 'content/members.1'], ['source', 'content/members.2/members.1/members.1'], ['source', 'content/members.4']]
		],
		[
			'once for each of two choices at one written path, one the factoring erased and one an edit writes there, under a choice an edit carves into a variant',
			"source: () => seq('(', choice(choice('a', choice()), optional('b')), ')')",
			{ bindings: "edits: { source: [{ '1/0': () => choice('x', choice()) }, { 1: variant('v') }, { 1: (_, old) => field('source_v', old) }] }" },
			[['source_v', ''], ['source_v', '']]
		],
		[
			'once for one choice written in two choice arms the shared-optional factoring reads as optionals, which copies its record twice onto the choice it builds',
			"source: ($) => { const e = choice(); return seq('(', choice(choice($.a, e), choice($.b, e)), ')'); }, a: () => /[a-z]+/, b: () => /[0-9]+/",
			{},
			[['source', 'members.1']]
		],
		[
			'once for one choice written twice, where the factoring erases one and a carve the other, into the variant that carries both',
			"source: () => { const e = choice(); return seq('(', choice(choice(choice('a', e), optional('b')), e), ')'); }",
			{ bindings: "edits: { source: [{ 1: variant('x') }, { 1: (_, old) => field('source_x', old) }] }" },
			[['source_x', '']]
		],
		[
			'inside the spelling of a token another site of the rule mints, when an edit gives the token back unchanged',
			SHARED_IN_RULE,
			{ bindings: 'edits: { _body: { 0: (_, old) => old } }' },
			[['_body', 'members.0']]
		],
		[
			'inside the spelling of a token another site of the rule mints, when an edit rewrites a part of the token',
			SHARED_IN_RULE,
			{ bindings: "edits: { _body: { '0/0': () => 'z' } }" },
			[['_body', 'members.0']]
		],
		[
			'inside the spelling of a token another site of the rule mints, when an edit wraps the token',
			SHARED_IN_RULE,
			{ bindings: "edits: { _body: { 0: (_, old) => token(seq(old, 'z')) } }" },
			[['_body', 'members.0']]
		]
	])('%s', async (_label, rules, layers, expected) => {
		expect(await emptyChoices(rules, layers)).toEqual(expected);
	});

	it.each([
		['as a whole rule body', "source: ($) => seq('(', optional($.e), ')'), e: () => choice()", [['e', '']]],
		['beside a keyword', "source: ($) => seq(choice('pub', choice()), $.id), id: () => /[a-z]+/", [['source', 'members.0/members.1']]],
		[
			'under a field',
			"source: ($) => seq('(', field('x', choice($.a, $.b, choice())), ')'), a: () => 'a', b: () => 'b'",
			[['source', 'members.1/content/members.2']]
		]
	])('is refused once when it survives every pass, %s', async (_label, rules, expected) => {
		expect(await emptyChoices(rules)).toEqual(expected);
	});

	it.each([
		['under the field enrich wraps it in', "source: ($) => repeat($.item), item: () => repeat1(choice())", {}, [['item', 'content/content']]],
		[
			'in an arm the clause hoist moves into a rule of its own',
			"source: ($) => choice(seq('a', choice($.id, choice())), seq('b', $.id)), id: () => /[a-z]+/",
			{},
			[['source_arm', 'members.1/members.1']]
		],
		['as the whole body of a token', "source: ($) => token(choice())", {}, [['source', '']]],
		['as the whole body of a named token', "source: ($) => seq('(', $.t, ')'), t: () => token(choice())", {}, [['t', '']]],
		['under a named alias', "source: ($) => seq('(', alias(choice(), $.empty), ')')", {}, [['_empty', '']]],
		[
			'under a named alias written twice over one choice',
			"source: ($) => { const none = choice(); return seq('(', alias(none, $.empty), ')', alias(none, $.empty)); }",
			{},
			[['_empty', '']]
		],
		[
			'as one choice written twice, once where factoring drops it and once where it survives, beside a token enrich rebuilds',
			"source: ($) => { const e = choice(); return seq('(', choice(choice($.a, e), optional($.b)), ')', e, $.t); }, a: () => /[a-z]+/, b: () => /[0-9]+/, t: () => token(choice())",
			{},
			[['source', 'members.1'], ['source', 'members.3'], ['t', '']]
		],
		['as the same choice written twice', "source: ($) => { const none = choice(); return seq('(', none, ')', none); }", {}, [['source', 'members.1'], ['source', 'members.3']]]
	])('is refused once where the final rules hold it when a pass moves it, %s', async (_label, rules, layers, expected) => {
		expect(await emptyChoices(rules, layers)).toEqual(expected);
	});

	it.each([
		['a rule that held only a token enrich rebuilds', "source: ($) => seq('(', $.t, ')'), t: () => token(choice())", "edits: { t: { '.': () => /x/ } }", []],
		[
			'a sibling beside a token enrich rebuilds',
			"source: ($) => seq('(', $.t, choice(), ')'), t: () => token(choice())",
			"edits: { source: { 2: token('y') } }",
			[['t', '']]
		],
		['the whole rule whose factoring erased it', FACTORED, "edits: { source: { '.': () => /x/ } }", []],
		['by redefinition the rule whose factoring erased it', FACTORED, "rules: { source: reauthored('alias-shape', () => /x/) }", []],
		['the factored choice that held it', FACTORED_IN_SEQ, "edits: { source: { 1: () => 'z' } }", []],
		['the content of the optional the factoring made, which keeps the optional', FACTORED_IN_SEQ, "edits: { source: { '1/0': () => 'z' } }", [['source', 'members.1']]],
		['nothing, after the factoring erased it', FACTORED_IN_SEQ, '', [['source', 'members.1']]],
		['nothing, and the clause hoist moves the optional sequence that holds the choice the factoring rewrote into a rule of its own', "source: ($) => seq('(', optional(seq(',', choice(choice($.a, choice()), optional($.b)), $.a)), ')'), a: () => 'a', b: () => 'b'", '', [['source_group', 'members.1']]],
		['the whole rule whose arm enrich lifted', LIFTED, "edits: { source: { '.': () => /x/ } }", []],
		['the arm enrich lifted', LIFTED, "edits: { source: { 0: () => 'z' } }", []],
		[
			'the token holding a choice enrich splits into forms under a precedence',
			"source: ($) => repeat($.text), text: () => prec(1, token(seq('[', choice('x', seq('y', 'z'), choice()), ']')))",
			"edits: { text: { '.': () => /fixed/ } }",
			[]
		],
		['the inline token that held it', INLINE_TOKEN, "edits: { source: { 1: () => /fixed/ } }", []],
		[
			'a sibling of the empty choice inside the inline token that held it, after the shared-optional factoring rewrote that choice',
			"source: () => seq('(', token(seq('[', choice(choice('x', choice()), optional('y')), ']')), ')')",
			"edits: { source: { 1: (_, old) => edit(old, { '0/1/0/1': () => 'fixed' }) } }",
			[['source_text', 'content/members.1']]
		],
		[
			'every variant an edit named, the empty arm among them',
			"source: ($) => seq('(', choice($.a, $.b, choice()), ')'), a: () => 'a', b: () => 'b'",
			"edits: { source: [{ '1/0': variant('a'), '1/1': variant('b'), '1/2': variant('none') }, { 0: () => 'p', 1: () => 'q', 2: () => 'r' }] }",
			[]
		],
		[
			'every variant an edit named inside an arm enrich lifted, the empty arm among them',
			"source: ($) => choice(seq('a', choice($.id, choice())), seq('b', $.id)), id: () => /[a-z]+/",
			"edits: { source: [{ '0/1/0': variant('id'), '0/1/1': variant('none') }, { 0: () => 'fixed-a', 1: () => 'fixed-b' }] }",
			[]
		],
		['the empty choice inside the inline token that held it', INLINE_TOKEN, "edits: { source: { 1: (_, old) => edit(old, { '0/1': () => 'fixed' }) } }", []],
		[
			'the rule with one whose optional choice holds the choice inside a repeat, and carves that choice into a variant',
			"source: ($) => seq('(', 'b', ')')",
			"rules: { source: reauthored('alias-shape', ($) => seq('(', choice(blank(), repeat(choice('a', choice())), 'b'), ')')) }, edits: { source: { 1: variant('x') } }",
			[['source_x', '']]
		],
		['the rule whose inline token shares its mint with a rule spelling the same token another way', SHARED_TOKEN, "edits: { a: { '.': () => /x/ } }", []],
		['the rule whose inline token shares its mint with a rule spelling the same token another way, minted second', SHARED_TOKEN_SECOND, "edits: { a: { '.': () => /x/ } }", []],
		[
			'the rule spelling the same token another way as the rule whose inline token shares its mint',
			SHARED_TOKEN,
			"edits: { _a: { '.': () => /x/ } }",
			[['a', 'members.1/content'], ['a', 'members.1/content']]
		],
		[
			'the start rule with one copying part of an arm enrich lifted from a rule it does not reach',
			UNREACHED_LIFT,
			"rules: { source: reauthored('alias-shape', ($) => seq(repeat($.id), copy.base('root_arm', '0'))) }",
			[['root_arm', '']]
		],
		[
			'the start rule with one copying the whole arm enrich lifted from a rule it does not reach',
			UNREACHED_LIFT,
			"rules: { source: reauthored('alias-shape', ($) => seq(repeat($.id), copy.base('root_arm'))) }",
			[['root_arm', ''], ['_root_arm_source', 'members.1/members.1']]
		]
	])('is refused only where the final rules hold it when an edit replaces %s', async (_label, rules, config, expected) => {
		const dir = mkdtempSync(resolve(tmpdir(), 'semmetree-empty-choice-'));
		const base = resolve(dir, 'base.js');
		writeFileSync(base, `module.exports = grammar({ name: "probe", extras: () => [], rules: { ${rules} } });\n`, 'utf8');
		try {
			const raw = await evaluateSemmetreeGrammar(base, 'probe', config);
			expect((raw.emptyChoices ?? []).map(({ ownerKind, path }) => [ownerKind, path])).toEqual(expected);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('is refused where a later layer carves into a variant the inline token an edit kept', async () => {
		const dir = mkdtempSync(resolve(tmpdir(), 'semmetree-empty-choice-'));
		const base = resolve(dir, 'base.js');
		writeFileSync(base, `module.exports = grammar({ name: "probe", extras: () => [], rules: { source: ($) => choice(token(seq('[', choice('x', choice()), ']')), seq('a', $.id)), id: () => /[a-z]+/ } });\n`, 'utf8');
		try {
			const raw = await evaluateSemmetreeGrammar(base, 'probe', 'edits: { source: { 0: (_, old) => old } }', undefined, { bindings: "edits: { source: { 0: variant('x') } }" });
			expect((raw.emptyChoices ?? []).map(({ ownerKind, path }) => [ownerKind, path])).toEqual([['source_x', 'content/members.1/members.1']]);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('is refused in each of three arms when two layers each name variants inside one of them', async () => {
		const dir = mkdtempSync(resolve(tmpdir(), 'semmetree-empty-choice-'));
		const base = resolve(dir, 'base.js');
		writeFileSync(base, `module.exports = grammar({ name: "probe", extras: () => [], rules: { source: ($) => choice(seq('a', choice($.id, choice())), seq('b', choice($.id, choice())), seq('c', choice($.id, choice()))), id: () => /[a-z]+/ } });\n`, 'utf8');
		try {
			const raw = await evaluateSemmetreeGrammar(base, 'probe', "edits: { source: { '2/1/0': variant('c_id'), '2/1/1': variant('c_none') } }", undefined, {
				bindings: "edits: { source: { '0/1/0': variant('a_id'), '0/1/1': variant('a_none') } }"
			});
			expect((raw.emptyChoices ?? []).map(({ ownerKind, path }) => [ownerKind, path])).toEqual([
				['source', 'members.1'],
				['source', 'members.2/members.1/members.1'],
				['source', 'members.4']
			]);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('is refused once where a copy of a mint the layer blanks holds it', async () => {
		const dir = mkdtempSync(resolve(tmpdir(), 'semmetree-empty-choice-'));
		const base = resolve(dir, 'base.js');
		writeFileSync(base, `module.exports = grammar({ name: "probe", extras: () => [], rules: { source: ($) => choice(seq('a', choice($.id, choice())), seq('b', $.id)), id: () => /[a-z]+/ } });\n`, 'utf8');
		try {
			const raw = await evaluateSemmetreeGrammar(base, 'probe', "rules: { source: reauthored('alias-shape', ($) => copy.base('source_arm')) }");
			expect((raw.emptyChoices ?? []).map(({ ownerKind, path }) => [ownerKind, path])).toEqual([['_source_arm_source', 'members.1/members.1']]);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it.each([
		['the whole rule whose factoring erased it', FACTORED, "{ source: { '.': () => /x/ } }", []],
		['the factored choice that held it', FACTORED_IN_SEQ, "{ source: { 1: () => 'z' } }", []],
		['the inline token that held it', INLINE_TOKEN, "{ source: { 1: () => /fixed/ } }", []],
		['nothing, after the factoring erased it', FACTORED_IN_SEQ, '{}', [['source', 'members.1']]],
		['nothing, and carves the optional the factoring made into a variant', FACTORED_IN_SEQ, "{ source: { 1: variant('x') } }", [['source_x', '']]],
		['nothing, and names the arms of the optional the factoring made as variants', FACTORED_IN_SEQ, "{ source: { '1/0/0': variant('a'), '1/0/1': variant('b') } }", [['source', '']]]
	])('is refused only where the final rules hold it when a later layer replaces %s', async (_label, rules, edits, expected) => {
		expect(await emptyChoicesUnder(rules, `edits: ${edits}`)).toEqual(expected);
	});

	it.each([
		[
			'narrows through a supertype whose body the factoring rewrote, which keeps the choice the supertype holds',
			"source: ($) => field('x', $._super), _super: ($) => choice($.c, choice(choice($.a, choice()), optional($.b))), a: () => 'a', b: () => 'b', c: () => 'c'",
			"supertypes: ($) => [$._super], edits: { source: { 'x:': narrow(match('a'), match('b')) } }",
			[['_super', 'members.1']]
		],
		[
			'narrows in place a hidden rule the factoring rewrote',
			"source: ($) => field('x', $._inner), _inner: ($) => choice(choice($.a, choice()), optional($.b)), a: () => 'a', b: () => 'b'",
			"edits: { source: { 'x:': narrow(match('a')) } }",
			[['_inner', '']]
		],
		[
			'carves a choice of fields into a variant, which the exclusive-field distribution does not split',
			"source: ($) => seq('(', choice(field('p', $.a), field('q', $.b), choice()), ')'), a: () => 'a', b: () => 'b'",
			"edits: { source: { 1: variant('pq') } }",
			[['source_pq', '']]
		]
	])('is refused where the final rules hold it when a later layer %s', async (_label, rules, config, expected) => {
		expect(await emptyChoicesUnder(rules, config)).toEqual(expected);
	});

	it('is refused once, under the name a later layer renames its rule to', async () => {
		expect(await emptyChoicesUnder("source: ($) => repeat($.item), item: () => repeat1(choice())", "edits: { item: { '.': rename('entry') } }")).toEqual([['entry', 'content/content']]);
	});
});
