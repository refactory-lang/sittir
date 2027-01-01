import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateSemmetreeGrammar } from '../../__tests__/helpers/semmetree-grammar.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';

const RULES = "src: ($) => seq('(', $.word, ')'), owner: ($) => seq('a', $.word)";

const SUPERTYPE_BASE =
	"module.exports = grammar({ name: 'demo', supertypes: ($) => [$._expr], rules: { source: ($) => repeat(choice($._expr, $.list)), list: ($) => seq('[', $._expr, ']'), _expr: ($) => choice($.a, $.b, $.c), a: () => 'a', b: () => 'b', c: () => 'c' } });\n";

async function withSupertypeBase(bindings: string) {
	const dir = mkdtempSync(join(tmpdir(), 'copy-named-'));
	try {
		const base = join(dir, 'base.js');
		writeFileSync(base, SUPERTYPE_BASE);
		return await evaluateSemmetreeGrammar(base, 'demo', '', undefined, { bindings });
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

const symbol = (name: string) => ({ type: 'SYMBOL', name });

const word = { type: 'FIELD', name: 'word', content: symbol('word') };

describe('a copy given a name', () => {
	it('takes that name in place of the one its source and context make', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', { bindings: "rules: { cp: ($) => seq(copy('src', { name: '_bracketed' }), 'z') }" });
		expect(raw.rules._bracketed).toMatchObject({ type: 'SEQ', members: [{ type: 'STRING', value: '(' }, word, { type: 'STRING', value: ')' }] });
		expect(raw.rules._src_cp).toBeUndefined();
	}, 60_000);

	it('keeps a part path beside the name', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', { bindings: "rules: { cp: ($) => seq(copy('src', { path: '1', name: '_inner' }), 'z') }" });
		expect(raw.rules._inner).toMatchObject(word);
		expect(raw.rules._src_1_cp).toBeUndefined();
	}, 60_000);

	it('is the rule of the rules: entry it is named for, with no rule between them, and joins its source supertype', async () => {
		const raw = await withSupertypeBase("rules: { _ab: () => copy('_expr', { name: '_ab' }), list: ($) => seq('[', $._ab, ']') }");
		expect(raw.rules._ab).toMatchObject({ type: 'CHOICE', members: [symbol('a'), symbol('b'), symbol('c')] });
		expect(raw.supertypes).toContain('_ab');
		expect(Object.keys(raw.rules).filter((name) => name.includes('_ab') && name !== '_ab')).toEqual([]);
	}, 60_000);

	it('narrows in place as the rule it is, leaving its source whole', async () => {
		const raw = await withSupertypeBase("rules: { _ab: () => edit(copy('_expr', { name: '_ab' }), { '.': narrow.except(match('c')) }), list: ($) => seq('[', $._ab, ']') }");
		expect(raw.rules._ab).toMatchObject({ type: 'CHOICE', members: [symbol('a'), symbol('b')] });
		expect(raw.rules._expr).toMatchObject({ type: 'CHOICE', members: [symbol('a'), symbol('b'), symbol('c')] });
	}, 60_000);
});

const KEY_BASE =
	"module.exports = grammar({ name: 'demo', rules: { source: ($) => repeat(choice($.pair, $.short)), pair: ($) => seq($._key, ':', $.word), short: ($) => seq('!', $._key), _key: ($) => choice($.word, $.num, $.computed), word: () => /[a-z]+/, num: () => /[0-9]+/, computed: ($) => seq('[', $.word, ']') } });\n";

const ONLY_WORD = "{ '.': narrow.except(match('num'), match('computed')) }";

async function withKeyBase(bindings: string) {
	const dir = mkdtempSync(join(tmpdir(), 'copy-narrow-'));
	try {
		const base = join(dir, 'base.js');
		writeFileSync(base, KEY_BASE);
		return await evaluateSemmetreeGrammar(base, 'demo', '', undefined, { bindings });
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

type Node = { readonly type: string; readonly name?: string; readonly content?: Node; readonly members?: readonly Node[] };

const referenced = (node: Node): string => (node.type === 'ALIAS' ? referenced(node.content!) : node.name!);
const armsOf = (node: Node): string[] => (node.type === 'CHOICE' ? node.members!.map(referenced) : [referenced(node)]);

describe('a narrow in an edit of a copy', () => {
	it('narrows the copy named for its own rules: entry', async () => {
		const raw = await withKeyBase(`rules: { _key_short: () => edit(copy('_key', { name: '_key_short' }), ${ONLY_WORD}), short: ($) => seq('!', $._key_short) }`);
		expect(armsOf(raw.rules._key_short as Node)).toEqual(['word']);
		expect(armsOf(raw.rules._key as Node)).toEqual(['word', 'num', 'computed']);
	}, 60_000);

	it('narrows an unnamed copy made inside an entry of another name', async () => {
		const raw = await withKeyBase(`rules: { short: ($) => seq('!', edit(copy('_key'), ${ONLY_WORD})) }`);
		const held = referenced((raw.rules.short as Node).members![1]!);
		expect(held).not.toBe('_key');
		expect(armsOf(raw.rules[held] as Node)).toEqual(['word']);
		expect(armsOf(raw.rules._key as Node)).toEqual(['word', 'num', 'computed']);
	}, 60_000);

	it('narrows a named copy made inside an entry of another name', async () => {
		const raw = await withKeyBase(`rules: { short: ($) => seq('!', edit(copy('_key', { name: '_key_word' }), ${ONLY_WORD})) }`);
		expect(referenced((raw.rules.short as Node).members![1]!)).toBe('_key_word');
		expect(armsOf(raw.rules._key_word as Node)).toEqual(['word']);
		expect(armsOf(raw.rules._key as Node)).toEqual(['word', 'num', 'computed']);
	}, 60_000);

	it('narrows a copy made inside an edit of another copy', async () => {
		const raw = await withKeyBase(`rules: { short: ($) => seq('!', edit(copy('pair'), { '0': ($, member) => edit(copy('_key'), ${ONLY_WORD}) })) }`);
		const pairCopy = raw.rules[referenced((raw.rules.short as Node).members![1]!)] as Node;
		const held = referenced(pairCopy.members![0]!);
		expect(held).not.toBe('_key');
		expect(armsOf(raw.rules[held] as Node)).toEqual(['word']);
		expect(armsOf(raw.rules._key as Node)).toEqual(['word', 'num', 'computed']);
	}, 60_000);
});

const PARAMS_BASE =
	"module.exports = grammar({ name: 'demo', rules: { program: ($) => repeat($.function_item), function_item: ($) => seq('fn', field('parameters', $.params)), params: ($) => seq(field('item', $._param), repeat(seq(',', field('item', $._param)))), _param: ($) => choice($.self_param, $.param), self_param: () => 'self', param: () => /[a-z]+/ } });\n";

describe('a lead in an edit of a copy', () => {
	it('leads the copy it edits, not the entry that makes the copy', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'copy-lead-'));
		try {
			const base = join(dir, 'base.js');
			writeFileSync(base, PARAMS_BASE);
			const raw = await evaluateSemmetreeGrammar(base, 'demo', '', undefined, {
				bindings: "rules: { function_item: ($) => seq('fn', field('parameters', edit(copy('params', { name: '_params_held' }), { '.': lead('item', 'receiver', match('self_param')) }))) }"
			});
			expect((raw.layerDiagnostics ?? []).map((d) => `${d.code} ${d.ownerKind ?? ''}`)).toEqual([]);
			expect(Object.keys(raw.rules).filter((name) => name.startsWith('__params_held_receiver') || name.startsWith('_params_held_receiver'))).not.toEqual([]);
			expect(raw.rules.params).toMatchObject({ type: 'SEQ', members: [{ type: 'FIELD', name: 'item' }, expect.anything()] });
			expect(raw.bindingEffects).toContainEqual(expect.objectContaining({ kind: 'lead', list: '_params_held', field: 'receiver' }));
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}, 60_000);
});
