import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateSemmetreeGrammar } from '../../__tests__/helpers/semmetree-grammar.ts';

let dir: string;
let baseModule: string;
let nestedModule: string;
let tokenModule: string;

beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), 'variant-field-choice-'));
	baseModule = join(dir, 'base.mjs');
	writeFileSync(
		baseModule,
		`export default grammar({
	name: 'usingtest',
	rules: {
		source_file: $ => repeat(choice($.declaration, $.header)),
		declaration: $ => seq(field('kind', choice('using', seq('await', 'using'))), $.identifier, ';'),
		header: $ => seq('(', field('kind', choice('using', seq('await', 'using'))), $.identifier, ')'),
		identifier: _ => /[a-z]+/
	}
});
`
	);
	nestedModule = join(dir, 'nested.mjs');
	writeFileSync(
		nestedModule,
		`export default grammar({
	name: 'nestedtest',
	rules: {
		source_file: $ => repeat($.declaration),
		declaration: $ => seq(field('kind', choice('a', seq('b', 'a'))), $.identifier, optional(seq(',', field('kind', choice('a', seq('b', 'a'))))), ';'),
		identifier: _ => /[a-z]+/
	}
});
`
	);
	tokenModule = join(dir, 'token.mjs');
	writeFileSync(
		tokenModule,
		`export default grammar({
	name: 'tokentest',
	rules: {
		source_file: $ => repeat($.rune),
		rune: _ => token(seq("'", choice(/[^'~]/, seq('~', choice(seq('x', /[0-9a-f]{2}/), choice('a', 'b')))), "'"))
	}
});
`
	);
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

type Shape = string | readonly Shape[] | { readonly [key: string]: Shape };

function shape(rule: unknown): Shape {
	const node = rule as { type: string; name?: string; value?: string; content?: unknown; members?: unknown[] };
	if (node.type === 'FIELD') return { [node.name!]: shape(node.content) };
	if (node.type === 'SEQ' || node.type === 'CHOICE') return node.members!.map(shape);
	if (node.type === 'OPTIONAL') return { optional: shape(node.content) };
	return node.value ?? node.name!;
}

const VARIANTS = `edits: { declaration: { 'kind:/0': variant('plain', { default: true }), 'kind:/1': variant('await') } }`;

describe('variants of a choice a field holds', () => {
	it('hoist whole-arm by the field name, each variant keeping the field around its arm', async () => {
		const { rules } = await evaluateSemmetreeGrammar(baseModule, 'usingtest', VARIANTS);
		const arms = rules.declaration as { type: string; members: { name: string; annotations?: Record<string, unknown> }[] };
		expect(arms.type).toBe('CHOICE');
		expect(arms.members.map((m) => [m.name, m.annotations?.variant, m.annotations?.default === true])).toEqual([
			['declaration_plain', 'plain', true],
			['declaration_await', 'await', false]
		]);
		expect(shape(rules.declaration_plain)).toEqual([{ kind: 'using' }, { identifier: 'identifier' }, ';']);
		expect(shape(rules.declaration_await)).toEqual([{ kind: ['await', 'using'] }, { identifier: 'identifier' }, ';']);
	}, 120_000);

	it('leave a rule that shares the hoisted arm on its own copy of the arm', async () => {
		const unbound = await evaluateSemmetreeGrammar(baseModule, 'usingtest');
		expect(shape(unbound.rules.header)).toEqual(['(', { kind: ['using', 'declaration_arm'] }, { identifier: 'identifier' }, ')']);
		const { rules } = await evaluateSemmetreeGrammar(baseModule, 'usingtest', VARIANTS);
		const [, kind] = shape(rules.header) as readonly Shape[];
		const [, copy] = (kind as { kind: readonly string[] }).kind;
		expect(copy).not.toBe('declaration_await');
		expect(copy).not.toBe('declaration_arm');
		expect(shape(rules[copy!])).toEqual(['await', 'using']);
	}, 120_000);

	it('keep one default when the declared default displaces one an earlier layer set', async () => {
		const layered = `edits: { declaration: [{ 'kind:/0': arm.default }, { 'kind:/0': variant('plain'), 'kind:/1': variant('await', { default: true }) }] }`;
		const { rules } = await evaluateSemmetreeGrammar(baseModule, 'usingtest', layered);
		const arms = rules.declaration as { members: { name: string; annotations?: Record<string, unknown> }[] };
		expect(arms.members.map((m) => [m.name, m.annotations?.default === true])).toEqual([
			['declaration_plain', false],
			['declaration_await', true]
		]);
	}, 120_000);

	it('patch each arm in place when the field also sits deeper in the rule', async () => {
		const { rules } = await evaluateSemmetreeGrammar(nestedModule, 'nestedtest', `edits: { declaration: { 'kind:/0': variant('a'), 'kind:/1': variant('b') } }`);
		const arms = { kind: ['declaration_a', 'declaration_b'] };
		expect(shape(rules.declaration)).toEqual([arms, { identifier: 'identifier' }, { optional: '_declaration_optional1' }, ';']);
		expect(shape(rules._declaration_optional1)).toEqual([',', arms]);
		expect(shape(rules.declaration_b)).toEqual(['b', 'a']);
	}, 120_000);

	it('keep a default addressed from the end when each arm is patched in place', async () => {
		const { rules } = await evaluateSemmetreeGrammar(nestedModule, 'nestedtest', `edits: { declaration: { 'kind:/-2': variant('a'), 'kind:/-1': variant('b', { default: true }) } }`);
		const defaults = (rule: unknown): unknown[] =>
			((rule as { members: { type: string; content?: { members?: { name: string; annotations?: Record<string, unknown> }[] } }[] }).members.find((m) => m.type === 'FIELD')!.content!.members ?? []).map((m) => [m.name, m.annotations?.default === true]);
		const expected = [
			['declaration_a', false],
			['declaration_b', true]
		];
		expect(defaults(rules.declaration)).toEqual(expected);
		expect(defaults(rules._declaration_optional1)).toEqual(expected);
	}, 120_000);
});

describe('variants of the forms inside one form of a token', () => {
	it('keep one default: the declared one displaces the one the forms start with', async () => {
		const { rules } = await evaluateSemmetreeGrammar(
			tokenModule,
			'tokentest',
			`edits: { rune: { 0: variant('plain', { default: true }), 1: variant('escaped'), '1/0': variant('hex'), '1/1': variant('simple', { default: true }) } }`
		);
		const defaults = (rule: unknown): unknown[] => (rule as { members: { name: string; annotations?: Record<string, unknown> }[] }).members.map((m) => [m.name, m.annotations?.default === true]);
		expect(defaults(rules.rune)).toEqual([['rune_plain', true], ['rune_escaped', false]]);
		expect(defaults(rules.rune_escaped)).toEqual([['rune_escaped_hex', false], ['rune_escaped_simple', true]]);
	});
});
