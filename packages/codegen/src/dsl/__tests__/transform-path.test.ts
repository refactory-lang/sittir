import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { parsePath, applyPath } from '../transform/transform-path.ts';
import { transform as transformRule } from '../transform/transform.ts';
import { withWireContext } from '../wire/wire.ts';
import type { Rule } from '@semmetree/model/rule';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';
import { readAnnotations } from '@semmetree/model/annotations';
import { field } from '../primitives/field.ts';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';

const transform: typeof transformRule = (rule, patches) => withWireContext(null, () => transformRule(rule, patches)).result;

// Helpers return `any` so tests can mix them freely with the
// transform path-helpers, which operate on the `RuntimeRule` supertype
// (narrower than semmetree's `Rule`). Casting here avoids `as any`
// boilerplate at every call site.
const sym = (name: string): any => ({ type: 'SYMBOL', name });
const str = (value: string): any => ({ type: 'STRING', value });
const seq = (...members: any[]): any => ({ type: 'SEQ', members });
const choice = (...members: any[]): any => ({ type: 'CHOICE', members });
const optional = (content: any): any => ({ type: 'OPTIONAL', content });
const blankChoice = (content: any): any => choice(content, { type: 'BLANK' });
const fld = (name: string, content: any): any => ({
	type: 'FIELD',
	name,
	content
});

beforeAll(() => {
	installFakeDsl();
});
afterAll(() => {
	restoreFakeDsl();
});

describe('parsePath()', () => {
	it('parses a single index', () => {
		expect(parsePath('0')).toEqual([{ kind: 'index', value: 0 }]);
		expect(parsePath('5')).toEqual([{ kind: 'index', value: 5 }]);
	});

	it('parses nested paths', () => {
		expect(parsePath('0/1/2')).toEqual([
			{ kind: 'index', value: 0 },
			{ kind: 'index', value: 1 },
			{ kind: 'index', value: 2 }
		]);
	});

	it('parses a quoted literal segment', () => {
		expect(parsePath('","')).toEqual([{ kind: 'literal', text: ',' }]);
		expect(parsePath('"::"')).toEqual([{ kind: 'literal', text: '::' }]);
	});

	it('parses a literal that contains the separator', () => {
		expect(parsePath('"/"')).toEqual([{ kind: 'literal', text: '/' }]);
		expect(parsePath('(token_tree_punctuation)/"/="')).toEqual([
			{ kind: 'kind-match', name: 'token_tree_punctuation' },
			{ kind: 'literal', text: '/=' }
		]);
	});

	it('parses a literal alongside the other segment kinds', () => {
		expect(parsePath('(block)/"{"/0')).toEqual([
			{ kind: 'kind-match', name: 'block' },
			{ kind: 'literal', text: '{' },
			{ kind: 'index', value: 0 }
		]);
	});

	it('rejects an unterminated literal', () => {
		expect(() => parsePath('(block)/","')).not.toThrow();
		expect(() => parsePath('(block)/",')).toThrow(/unterminated literal/);
	});

	it('parses wildcard _ segments', () => {
		expect(parsePath('_')).toEqual([{ kind: 'wildcard' }]);
		expect(parsePath('0/_/1')).toEqual([
			{ kind: 'index', value: 0 },
			{ kind: 'wildcard' },
			{ kind: 'index', value: 1 }
		]);
	});

	it('parses kind-match segments (name in parentheses)', () => {
		expect(parsePath('(foo)')).toEqual([{ kind: 'kind-match', name: 'foo' }]);
		expect(parsePath('0/(_expression)/1')).toEqual([
			{ kind: 'index', value: 0 },
			{ kind: 'kind-match', name: '_expression' },
			{ kind: 'index', value: 1 }
		]);
	});

	it('parses field-traversal segments (name with colon suffix)', () => {
		expect(parsePath('foo:')).toEqual([{ kind: 'fieldName', name: 'foo' }]);
		expect(parsePath('0/elements:/1')).toEqual([
			{ kind: 'index', value: 0 },
			{ kind: 'fieldName', name: 'elements' },
			{ kind: 'index', value: 1 }
		]);
	});

	it('parses negative-index segments', () => {
		expect(parsePath('0/-1')).toEqual([
			{ kind: 'index', value: 0 },
			{ kind: 'index', value: -1 }
		]);
	});

	it('rejects empty path', () => {
		expect(() => parsePath('')).toThrow(/non-empty/);
	});

	it('rejects leading slash', () => {
		expect(() => parsePath('/0')).toThrow(/leading\/trailing slash/);
	});

	it('rejects trailing slash', () => {
		expect(() => parsePath('0/')).toThrow(/leading\/trailing slash/);
	});

	it('rejects * with migration error — use _ instead', () => {
		expect(() => parsePath('*')).toThrow(/path segment '\*' is no longer valid — use '_' for wildcard/);
		expect(() => parsePath('0/*/1')).toThrow(/path segment '\*' is no longer valid/);
	});

	it('rejects bare kind name with migration error — use (name) instead', () => {
		expect(() => parsePath('foo')).toThrow(
			/bare kind name 'foo' is no longer valid as a path segment — use '\(foo\)' instead/
		);
		expect(() => parsePath('0/_expression/1')).toThrow(/bare kind name '_expression' is no longer valid/);
	});

	it('rejects segments that match neither index/wildcard/kind-name/field-name', () => {
		expect(() => parsePath('0/1a/1')).toThrow(/invalid segment '1a'/);
	});
});

describe('applyPath()', () => {
	it('applies a patch at a literal segment', () => {
		const rule = seq(str('{'), sym('body'), str('}'));
		const out = applyPath(rule, parsePath('"}"'), str('END'));
		expect((out as any).members[2]).toEqual(str('END'));
	});

	it('skips a literal that no member carries', () => {
		const rule = seq(str('{'), sym('body'));
		expect(() => applyPath(rule, parsePath('"}"'), str('END'))).toThrow(/no literal/);
	});

	it('replaces at a single top-level index', () => {
		const rule = seq(str('('), sym('expr'), str(')'));
		const result = applyPath(rule, [{ kind: 'index', value: 1 }], fld('content', sym('expr')));
		expect((result as any).members[1]).toMatchObject({
			type: 'FIELD',
			name: 'content'
		});
	});

	it('descends into nested seq via path', () => {
		const rule = seq(str('('), seq(sym('a'), sym('b'), sym('c')), str(')'));
		const result = applyPath(
			rule,
			[
				{ kind: 'index', value: 1 },
				{ kind: 'index', value: 1 }
			],
			fld('middle', sym('b'))
		);
		const inner = (result as any).members[1];
		expect(inner.members[1]).toMatchObject({ type: 'FIELD', name: 'middle' });
		// Other positions untouched
		expect(inner.members[0]).toMatchObject({ type: 'SYMBOL', name: 'a' });
		expect(inner.members[2]).toMatchObject({ type: 'SYMBOL', name: 'c' });
	});

	it('descends into an optional, a choice with a blank, at index 0', () => {
		const rule = seq(blankChoice(sym('inner')), sym('after'));
		const result = applyPath(
			rule,
			[
				{ kind: 'index', value: 0 },
				{ kind: 'index', value: 0 }
			],
			fld('opt', sym('inner'))
		);
		const opt = (result as any).members[0];
		expect(opt).toMatchObject({ type: 'CHOICE' });
		expect(opt.members[0]).toMatchObject({ type: 'FIELD', name: 'opt' });
		expect(opt.members[1]).toEqual({ type: 'BLANK' });
	});

	it('throws on out-of-bounds index', () => {
		const rule = seq(sym('a'), sym('b'));
		expect(() => applyPath(rule, [{ kind: 'index', value: 5 }], fld('x', sym('a')))).toThrow(
			/index 5 out of bounds in SEQ of length 2/
		);
	});

	it('throws on out-of-bounds in wrapper', () => {
		const rule = optional(sym('inner'));
		expect(() => applyPath(rule, [{ kind: 'index', value: 1 }], fld('x', sym('inner')))).toThrow(
			/index 1 out of bounds.*OPTIONAL.*single content/
		);
	});

	describe('wildcards (_)', () => {
		it('applies to every member of a choice', () => {
			const rule = choice(seq(sym('a'), sym('b')), seq(sym('c'), sym('d')));
			const result = applyPath(rule, [{ kind: 'wildcard' }, { kind: 'index', value: 0 }], (m) => fld('first', m));
			const branches = (result as any).members;
			expect(branches[0].members[0]).toMatchObject({
				type: 'FIELD',
				name: 'first'
			});
			expect(branches[1].members[0]).toMatchObject({
				type: 'FIELD',
				name: 'first'
			});
			// Second position untouched in both branches
			expect(branches[0].members[1]).toMatchObject({
				type: 'SYMBOL',
				name: 'b'
			});
			expect(branches[1].members[1]).toMatchObject({
				type: 'SYMBOL',
				name: 'd'
			});
		});

		it('an override field applied through a field wrapper replaces it instead of nesting', () => {
			const rule = fld('elements', { type: 'REPEAT1', content: choice(sym('a'), sym('b')) });
			const result = applyPath(rule, [{ kind: 'wildcard' }], (m) => fld('modifier', m));
			expect(result).toMatchObject({ type: 'FIELD', name: 'modifier', content: { type: 'REPEAT1' } });
			expect((result as any).content.content).toMatchObject({ type: 'CHOICE' });
		});

		it('throws on zero-match wildcard', () => {
			const rule = seq(str('('), str(')'));
			// Wildcard at position 0 is fine, but trying to descend further
			// into string members will fail every time → zero applied → throw.
			expect(() => applyPath(rule, [{ kind: 'wildcard' }, { kind: 'index', value: 0 }], fld('x', sym('y')))).toThrow(
				/wildcard matched zero/
			);
		});

		it('skips a member a field segment finds no field in, but lets through the error from a field of another name', () => {
			expect(applyPath(choice(fld('a', sym('x')), str(';')), parsePath('_/a:'), sym('z'))).toEqual(choice(fld('a', sym('z')), str(';')));
			expect(() => applyPath(choice(fld('a', sym('x')), fld('b', sym('y'))), parsePath('_/a:'), sym('z'))).toThrow(
				/path segment 'a:' doesn't match field name 'b' at this position/
			);
		});

		it('lets through the error a field segment meets at one of several fields it names', () => {
			const twoFields = seq(fld('a', fld('b', sym('x'))), fld('a', fld('c', sym('y'))));
			expect(() => applyPath(choice(twoFields, fld('a', fld('b', sym('w')))), parsePath('_/a:/b:'), sym('z'))).toThrow(
				/path segment 'b:' doesn't match field name 'c' at this position/
			);
		});

		it('skips a member whose first match skips, before a later match could err', () => {
			const skipThenErr = seq(fld('a', str(';')), fld('a', fld('c', sym('x'))));
			expect(applyPath(choice(skipThenErr, fld('a', seq(fld('b', sym('w'))))), parsePath('_/a:/b:'), sym('z'))).toEqual(choice(skipThenErr, fld('a', seq(fld('b', sym('z'))))));
		});
	});

	describe('field traversal (fieldName segment)', () => {
		it('descends through a field wrapper when name matches', () => {
			const rule = seq(fld('name', sym('identifier')), fld('body', sym('block')));
			const result = applyPath(
				rule,
				[
					{ kind: 'index', value: 1 },
					{ kind: 'fieldName', name: 'body' }
				],
				sym('new_block')
			);
			const bodyField = (result as any).members[1];
			expect(bodyField).toMatchObject({ type: 'FIELD', name: 'body' });
			expect(bodyField.content).toMatchObject({
				type: 'SYMBOL',
				name: 'new_block'
			});
		});

		it('throws when the subtree at that position holds no field of the name', () => {
			const rule = seq(sym('identifier'), sym('body'));
			expect(() =>
				applyPath(
					rule,
					[
						{ kind: 'index', value: 1 },
						{ kind: 'fieldName', name: 'body' }
					],
					sym('new_body')
				)
			).toThrow(/path segment 'body:' names no field of this subtree/);
		});

		it('applies a path inside the field that a field segment finds among a seq', () => {
			const rule = seq(str('x'), fld('body', seq(sym('a'), sym('b'))));
			expect(applyPath(rule, parsePath('body:/0'), sym('c'))).toEqual(seq(str('x'), fld('body', seq(sym('c'), sym('b')))));
		});

		it('removes a field whose content the patch blanks, since a field over a blank captures nothing', () => {
			const rule = seq(choice(fld('static', str('static')), { type: 'BLANK' }), fld('body', sym('block')));
			expect(applyPath(rule, parsePath('static:'), { type: 'BLANK' })).toEqual(seq(choice({ type: 'BLANK' }, { type: 'BLANK' }), fld('body', sym('block'))));
		});

		it('applies a field segment on a node that is no field to every field of that name below it, through precedence and wrappers', () => {
			const rule = { type: 'PREC_DYNAMIC', value: 1, content: seq(fld('value', sym('a')), blankChoice(fld('value', sym('b')))) };
			expect(applyPath(rule, parsePath('value:'), sym('c'))).toEqual({ type: 'PREC_DYNAMIC', value: 1, content: seq(fld('value', sym('c')), blankChoice(fld('value', sym('c')))) });
		});

		it.each([
			['the precedence a replacement states stands in place of the one there', { type: 'PREC', value: 1, content: sym('a') }, { type: 'PREC', value: 0, content: sym('b') }, { type: 'PREC', value: 0, content: sym('b') }],
			['an associativity too', { type: 'PREC_LEFT', value: 1, content: sym('a') }, { type: 'PREC', value: 2, content: sym('b') }, { type: 'PREC', value: 2, content: sym('b') }],
			['every precedence nested there gives way', { type: 'PREC', value: 1, content: { type: 'PREC', value: 3, content: sym('a') } }, { type: 'PREC', value: 0, content: sym('b') }, { type: 'PREC', value: 0, content: sym('b') }],
			['a dynamic one stands beside a static one', { type: 'PREC', value: 1, content: sym('a') }, { type: 'PREC_DYNAMIC', value: 2, content: sym('b') }, { type: 'PREC', value: 1, content: { type: 'PREC_DYNAMIC', value: 2, content: sym('b') } }],
			['a replacement that states none keeps the one there', { type: 'PREC', value: 1, content: sym('a') }, sym('b'), { type: 'PREC', value: 1, content: sym('b') }]
		])('%s', (_what, rule: any, patch: any, expected) => {
			expect(applyPath(rule, parsePath('.'), patch)).toEqual(expected);
			expect(applyPath(rule, parsePath('.'), () => patch)).toEqual(expected);
			expect(applyPath(seq(str('x'), rule), parsePath('1'), patch)).toEqual(seq(str('x'), expected));
		});

		it('does not reach a field of the name under a field of another name or behind a symbol', () => {
			expect(() => applyPath(seq(fld('outer', fld('value', sym('a')))), parsePath('value:'), sym('c'))).toThrow(/path segment 'value:' names no field of this subtree/);
			expect(() => applyPath(seq(sym('holder')), parsePath('value:'), sym('c'))).toThrow(/path segment 'value:' names no field of this subtree/);
		});

		it('throws when the field name at that position does not match', () => {
			const rule = fld('name', sym('identifier'));
			expect(() => applyPath(rule, [{ kind: 'fieldName', name: 'body' }], sym('new_identifier'))).toThrow(
				/path segment 'body:' doesn't match field name 'name' at this position/
			);
		});
	});
});

describe('transform() — object form with path keys', () => {
	it('applies a path inside another entry before that entry, so both keep their pre-edit positions, and keeps key order otherwise', () => {
		const rule = seq(sym('a'), seq(sym('b'), sym('c')));
		const r = transform(rule, { '0': field('first'), '1': field('outer'), '1/0': field('inner') }) as any;
		expect(r.members[0]).toMatchObject({ type: 'FIELD', name: 'first', content: sym('a') });
		expect(r.members[1]).toMatchObject({ type: 'FIELD', name: 'outer', content: { type: 'SEQ' } });
		expect(r.members[1].content.members[0]).toMatchObject({ type: 'FIELD', name: 'inner', content: sym('b') });
	});

	it('applies a single path-addressed patch using _ wildcard', () => {
		const rule = seq(sym('a'), sym('b'));
		// The path key '_' marks this as path mode (not flat positional).
		// Use the wildcard to apply to all members for the smoke test.
		const flat = transform(rule, { _: fld('any', sym('a')) } as Record<string, Rule>);
		const r = flat as any;
		expect(r.members[0]).toMatchObject({
			type: 'FIELD',
			name: 'any'
		});
		expect(readAnnotations(r.members[0])?.fieldSource).toBe('override');
		expect(r.members[1]).toMatchObject({
			type: 'FIELD',
			name: 'any'
		});
		expect(readAnnotations(r.members[1])?.fieldSource).toBe('override');
	});

	it('a wildcard field(name) on an enrich-fielded repeat renames the slot', () => {
		const rule = {
			...fld('elements', { type: 'REPEAT1', content: choice(sym('a'), sym('b')) }),
			annotations: { fieldSource: 'enriched' }
		};
		const result = transform(rule, { _: field('modifier') }) as any;
		expect(result).toMatchObject({ type: 'FIELD', name: 'modifier', content: { type: 'REPEAT1' } });
		expect(readAnnotations(result)?.fieldSource).toBe('override');
	});

	it("a field(name) over an existing field renames it and keeps the field's annotations", () => {
		const rule = seq({ ...fld('pattern', sym('match_pattern')), annotations: { flattened: true } }, str('=>'));
		const result = transform(rule, { '0': field('match') }) as any;
		expect(result.members[0]).toMatchObject({ type: 'FIELD', name: 'match', content: { type: 'SYMBOL', name: 'match_pattern' }, annotations: { flattened: true } });
		expect(readAnnotations(result.members[0])?.fieldSource).toBe('override');
	});

	it('reaches into nested structure via path', () => {
		const rule = seq(seq(sym('a'), sym('b')), sym('outer'));
		const result = transform(rule, {
			'0/1': fld('inner_b', sym('b'))
		} as Record<string, Rule>);
		const r = result as any;
		expect(r.members[0].members[1]).toMatchObject({
			type: 'FIELD',
			name: 'inner_b'
		});
	});

	it('applies multiple patches', () => {
		const rule = seq(seq(sym('a'), sym('b')), sym('c'));
		const result = transform(rule, {
			'0/0': fld('first', sym('a')),
			'1': fld('outer', sym('c'))
		} as Record<string, Rule>);
		const r = result as any;
		expect(r.members[0].members[0]).toMatchObject({
			type: 'FIELD',
			name: 'first'
		});
		expect(r.members[1]).toMatchObject({ type: 'FIELD', name: 'outer' });
	});
});

describe('transform() — object form (flat positional, backward-compat)', () => {
	it('still works with the original Record<number, Rule> shape', () => {
		const rule = seq(sym('a'), sym('b'));
		const result = transform(rule, { 0: fld('first', sym('a')) });
		const r = result as any;
		expect(r.members[0]).toMatchObject({
			type: 'FIELD',
			name: 'first'
		});
		expect(readAnnotations(r.members[0])?.fieldSource).toBe('override');
	});

	it('unwraps an enrich-shaped field on the original member before re-wrapping', async () => {
		// This is the explicit fix for enrich+override nested-field
		// bugs. When enrich has already wrapped a seq member as
		// `field('expr', $.expr)` — enrich's real symbol-to-field shape
		// (fieldName === symbolName; see `isEnrichShapedFieldWrapper`) —
		// and the override's transform patches that position with a
		// one-arg `field('new')` placeholder, resolvePatch must unwrap
		// the enrich-shaped layer so the result is
		// `field('new', $.expr, source: 'override')`, NOT
		// `field('new', field('expr', $.expr), source: 'override')`.
		// Per the 2026-07-02 user decision, this transparency is derived
		// structurally (shape), not from the `source` provenance tag —
		// the `source: 'enriched'` here documents realistic enrich
		// output but is not what makes the wrapper transparent.
		const { field: oneArgField } = await import('../primitives/field.ts');
		const rule = seq(
			// Simulate enrich's symbol-to-field wrapper on position 0.
			{
				type: 'FIELD',
				name: 'expr',
				content: sym('expr'),
				annotations: { fieldSource: 'enriched' }
			} as Rule<'evaluate'>,
			sym('rhs')
		);
		// One-arg field placeholder + flat positional transform.
		const result = transform(rule, { 0: oneArgField('override_name') as Rule<'evaluate'> });
		const r = result as any;
		expect(r.members[0]).toMatchObject({
			type: 'FIELD',
			name: 'override_name',
			// Inner content is the original symbol, NOT a nested field.
			content: { type: 'SYMBOL', name: 'expr' }
		});
		expect(readAnnotations(r.members[0])?.fieldSource).toBe('override');
		// Belt-and-suspenders: the inner content must not itself be a field.
		expect(r.members[0].content.type).not.toBe('FIELD');
	});
});

describe('transform() — flat positional keys on a CHOICE with heterogeneous arms', () => {
	it('patches every arm that has the position, leaves shorter arms untouched', () => {
		const rule = choice(seq(sym('a'), sym('b')), seq(sym('c')));
		const result = transform(rule, { 1: fld('right', sym('b')) });
		const r = result as any;
		expect(r.members[0].members[1]).toMatchObject({ type: 'FIELD', name: 'right' });
		expect(r.members[1].members[0]).toMatchObject({ type: 'SYMBOL', name: 'c' });
	});

	it('throws a clear error when NO arm has the target position (not a misleading out-of-bounds crash on an unrelated arm)', () => {
		// Neither arm has position 5 — this used to crash blaming whichever
		// arm the recursion happened to visit first ("index 5 out of bounds
		// in SEQ of length 2"), not the real problem (flat keys can't select
		// one specific choice arm).
		const rule = choice(seq(sym('a'), sym('b')), seq(sym('c'), sym('d')));
		expect(() => transform(rule, { 5: fld('x', sym('y')) })).toThrow(/matched no choice arm/);
	});

	it('a bare literal/symbol arm is silently left unchanged, not treated as a match', () => {
		const rule = choice(seq(sym('a'), sym('b')), str('_'));
		const result = transform(rule, { 1: fld('right', sym('b')) });
		const r = result as any;
		expect(r.members[0].members[1]).toMatchObject({ type: 'FIELD', name: 'right' });
		expect(r.members[1]).toMatchObject({ type: 'STRING', value: '_' });
	});

	it('still throws immediately when the SEQ is the direct top-level target (no enclosing choice to fall back to)', () => {
		const rule = seq(sym('a'), sym('b'));
		expect(() => transform(rule, { 5: fld('x', sym('y')) })).toThrow(/out of bounds/);
	});
});

describe('transform() — field() override unifies already-fielded choice arms', () => {
	it('renames a hand-authored, differently-named field arm rather than nesting a new field around it', async () => {
		const { field: oneArgField } = await import('../primitives/field.ts');
		// Two arms are already fielded under names that differ from their
		// wrapped symbol's name ('source' vs 'string', 'target' vs
		// 'identifier') — neither is enrich-shaped (see
		// `isEnrichShapedFieldWrapper`), so this exercises the broadened
		// `isFieldLike` check in `unifyChoiceArmFieldNames` rather than the
		// narrower enrich-only case already covered above. The third arm has
		// no existing field and must be left untouched.
		const rule = seq(choice(fld('source', sym('string')), fld('target', sym('identifier')), sym('other')), sym('rest'));
		const result = transform(rule, { 0: oneArgField('from_clause') as Rule<'evaluate'> });
		const r = result as any;
		expect(r.members[0]).toMatchObject({ type: 'FIELD', name: 'from_clause' });
		const choiceNode = r.members[0].content;
		expect(choiceNode.type).toBe('CHOICE');
		expect(choiceNode.members[0]).toMatchObject({
			type: 'FIELD',
			name: 'from_clause',
			content: { type: 'SYMBOL', name: 'string' }
		});
		expect(choiceNode.members[1]).toMatchObject({
			type: 'FIELD',
			name: 'from_clause',
			content: { type: 'SYMBOL', name: 'identifier' }
		});
		// Not nested: each renamed arm's content is the original symbol directly.
		expect(choiceNode.members[0].content.type).not.toBe('FIELD');
		expect(choiceNode.members[1].content.type).not.toBe('FIELD');
		// An arm with no existing field is left as-is.
		expect(choiceNode.members[2]).toMatchObject({ type: 'SYMBOL', name: 'other' });
	});
});

describe('applyPath() — kind-match + negative index', () => {
	it('kind-match wraps every occurrence recursively (new (name) syntax)', async () => {
		const { field: oneArgField } = await import('../primitives/field.ts');
		// seq(expr, ',', seq(expr, ',', expr)) — three _expression refs.
		const rule = seq(sym('_expression'), str(','), seq(sym('_expression'), str(','), sym('_expression')));
		const result = transform(rule, {
			'(_expression)': oneArgField('elements') as Rule<'evaluate'>
		});
		const r = result as any;
		expect(r.members[0]).toMatchObject({ type: 'FIELD', name: 'elements' });
		expect(r.members[2].members[0]).toMatchObject({
			type: 'FIELD',
			name: 'elements'
		});
		expect(r.members[2].members[2]).toMatchObject({
			type: 'FIELD',
			name: 'elements'
		});
		// The literal `,` tokens stay untouched.
		expect(r.members[1]).toMatchObject({ type: 'STRING', value: ',' });
	});

	it('kind-match skips occurrences already inside a named field (new (name) syntax)', async () => {
		const { field: oneArgField } = await import('../primitives/field.ts');
		// rust's array_expression `[x; N]` shape: first _expression is
		// bare, second is inside `field('length', _expression)`. A
		// kind-match on `_expression` must label the bare one as
		// `elements` but leave the pre-fielded `length` intact.
		const rule = seq(sym('_expression'), str(';'), {
			type: 'FIELD',
			name: 'length',
			content: sym('_expression')
		} as Rule<'evaluate'>);
		// Kind-match from root: `(_expression)` finds all bare occurrences,
		// skips any already inside a named field wrapper.
		const result = transform(rule, {
			'(_expression)': oneArgField('elements') as Rule<'evaluate'>
		});
		const r = result as any;
		expect(r.members[0]).toMatchObject({ type: 'FIELD', name: 'elements' });
		// The pre-fielded `length` slot survives unchanged.
		expect(r.members[2]).toMatchObject({
			type: 'FIELD',
			name: 'length',
			content: { type: 'SYMBOL', name: '_expression' }
		});
	});

	it('kind-match ending a path addresses an alias that shows the kind, as a query sees the tree, and never sees through an alias to its content', () => {
		const shown = (content: any, value: string): any => ({ type: 'ALIAS', named: true, value, content });
		const rule = seq(shown(sym('function_definition'), 'method_declaration'), sym('method_declaration'), fld('name', shown(sym('function_definition'), 'method_declaration')), shown(sym('identifier'), 'property_identifier'));
		const beside = (member: any): any => choice(member, sym('constructor_declaration'));
		const at = (path: string, within: any = rule): any => withWireContext(null, () => applyPath(within, parsePath(path), beside)).result;
		const r = at('(method_declaration)');
		expect(r.members[0]).toEqual(choice(shown(sym('function_definition'), 'method_declaration'), sym('constructor_declaration')));
		expect(r.members[1]).toEqual(choice(sym('method_declaration'), sym('constructor_declaration')));
		expect(r.members[2]).toEqual(rule.members[2]);
		expect(r.members[3]).toEqual(rule.members[3]);
		expect(() => at('(function_definition)')).toThrow(/matched zero occurrences/);
	});

	it('a kind-match or a field name searches an enrich group lift as part of its owner, as positional descent does', () => {
		const lift = { type: 'SYMBOL', name: '_list_optional1', annotations: { symbolSource: 'group-lift' } };
		const element = choice(sym('_pattern'), sym('parameter'));
		const rule = seq(str('|'), blankChoice(lift), str('|'));
		const beside = (member: any): any => choice(member, sym('marked'));
		const at = (path: string, body: any) =>
			withWireContext('list', () => applyPath(rule, parsePath(path), beside), { grammar: { rules: { _list_optional1: body } } });
		const bare = at('(_pattern)', seq(element, { type: 'REPEAT', content: seq(str(','), element) }));
		const marked = choice(choice(sym('_pattern'), sym('marked')), sym('parameter'));
		expect(bare.result).toEqual(rule);
		expect(bare.ctx.liftBodies.get('_list_optional1')).toEqual(seq(marked, { type: 'REPEAT', content: seq(str(','), marked) }));
		const fielded = at('items:/(_pattern)', seq(str('<'), fld('items', element)));
		expect(fielded.ctx.liftBodies.get('_list_optional1')).toEqual(seq(str('<'), fld('items', marked)));
		expect(() => at('(missing)', seq(element))).toThrow(/matched zero occurrences/);
	});

	it('edits a group lift once per entry, however many references reach it', () => {
		const lift = { type: 'SYMBOL', name: '_list_element', annotations: { symbolSource: 'group-lift' } };
		const rule = seq(lift, { type: 'REPEAT', content: seq(str(','), lift) });
		const body = choice(sym('identifier'), seq(str('&'), sym('identifier')));
		const bang = (member: any): any => seq(member, str('!'));
		const { result, ctx } = withWireContext('list', () => applyPath(rule, parsePath('(identifier)'), bang), {
			grammar: { rules: { _list_element: body } }
		});
		expect(result).toEqual(rule);
		expect(ctx.liftBodies.get('_list_element')).toEqual(choice(bang(sym('identifier')), seq(str('&'), bang(sym('identifier')))));
	});

	it('negative index resolves from the end (-1 = last member)', async () => {
		const { field: oneArgField } = await import('../primitives/field.ts');
		// Use a symbol (not a bare string) as the last member so the
		// result isn't routed through maybeKeywordSymbol's bare-STRING
		// synthesis path — we just want to verify the index resolution.
		const rule = seq(str('struct'), sym('name'), sym('body'));
		const result = transform(rule, { '-1': oneArgField('body_field') as Rule<'evaluate'> });
		const r = result as any;
		expect(r.members[2]).toMatchObject({
			type: 'FIELD',
			name: 'body_field',
			content: { type: 'SYMBOL', name: 'body' }
		});
		// Other positions untouched.
		expect(r.members[0]).toMatchObject({ type: 'STRING', value: 'struct' });
	});
});

describe('applyPath() — a patch preserves the wrappers it descends through', () => {
	const overrideMeta = () => ({ fieldSource: 'override' as const });

	it('keeps a field wrapper metadata when descending by index', () => {
		const rule = fld('trait_clause', seq(sym('a'), sym('b')));
		rule.annotations = overrideMeta();

		const result = applyPath(rule, parsePath('0/1'), sym('patched')) as any;

		expect(result.type).toBe('FIELD');
		expect(result.name).toBe('trait_clause');
		expect(result.content.members[1]).toEqual({ type: 'SYMBOL', name: 'patched' });
		expect(readAnnotations(result)?.fieldSource).toBe('override');
	});

	it('keeps a field wrapper metadata when descending by field name', () => {
		const rule = fld('trait_clause', sym('original'));
		rule.annotations = overrideMeta();

		const result = applyPath(rule, parsePath('trait_clause:'), sym('patched')) as any;

		expect(result.content).toEqual({ type: 'SYMBOL', name: 'patched' });
		expect(readAnnotations(result)?.fieldSource).toBe('override');
	});

	it('keeps a wrapper properties when a kind-match walks through it', () => {
		// A kind-match never descends into a named field (see
		// `applyKindMatchToSymbol`), so the walk reaches a wrapper
		// rebuild through the unnamed wrappers only.
		const rule = seq(blankChoice(sym('target')), sym('tail'));
		rule.members[0].annotations = overrideMeta();

		const result = applyPath(rule, parsePath('(target)'), sym('patched')) as any;

		const wrapper = result.members[0];
		expect(wrapper.type).toBe('CHOICE');
		expect(wrapper.members).toEqual([{ type: 'SYMBOL', name: 'patched' }, { type: 'BLANK' }]);
		expect(readAnnotations(wrapper)?.fieldSource).toBe('override');
	});

	it('keeps an optional properties when descending through it', () => {
		const rule = blankChoice(seq(sym('a'), sym('b')));
		rule.annotations = overrideMeta();

		const result = applyPath(rule, parsePath('0/0'), sym('patched')) as any;

		expect(result.type).toBe('CHOICE');
		expect(result.members[0].members[0]).toEqual({ type: 'SYMBOL', name: 'patched' });
		expect(readAnnotations(result)?.fieldSource).toBe('override');
	});

	it('keeps a delimited repeat separator/leading/trailing', () => {
		const rule: any = {
			type: 'REPEAT1',
			content: seq(sym('a'), sym('b')),
			separator: str(','),
			leading: false,
			trailing: true,
			annotations: overrideMeta()
		};

		const result = applyPath(rule, parsePath('0/1'), sym('patched')) as any;

		expect(result.type).toBe('REPEAT1');
		expect(result.content.members[1]).toEqual({ type: 'SYMBOL', name: 'patched' });
		expect(result.separator).toEqual({ type: 'STRING', value: ',' });
		expect(result.leading).toBe(false);
		expect(result.trailing).toBe(true);
		expect(readAnnotations(result)?.fieldSource).toBe('override');
	});

	it('does not carry over an own key whose value is undefined', () => {
		const rule = fld('name', sym('original'));
		rule.metadata = undefined;

		const result = applyPath(rule, parsePath('0'), sym('patched')) as any;

		expect('metadata' in result).toBe(false);
	});

	it('rebuilds through the runtime constructor rather than spreading the original', () => {
		installFakeDsl({
			field: (name: string, content: unknown) => ({ type: 'FIELD', name, content, builtByRuntime: true })
		});
		try {
			const rule = fld('name', sym('original'));
			rule.annotations = overrideMeta();

			const result = applyPath(rule, parsePath('0'), sym('patched')) as any;

			expect(result.builtByRuntime).toBe(true);
			expect(readAnnotations(result)?.fieldSource).toBe('override');
		} finally {
			restoreFakeDsl();
		}
	});

	it('carries nothing over when the constructor normalizes to a different type', () => {
		// Tree-sitter's own `optional()` yields a CHOICE, not an
		// OPTIONAL. A reconstruction of a different type is whatever the
		// constructor made it, so the original's properties do not apply.
		installFakeDsl({
			optional: (content: unknown) => ({ type: 'CHOICE', members: [content, { type: 'BLANK' }] })
		});
		try {
			const rule = optional(sym('original'));
			rule.annotations = overrideMeta();

			const result = applyPath(rule, parsePath('0'), sym('patched')) as any;

			expect(result.type).toBe('CHOICE');
			expect('metadata' in result).toBe(false);
		} finally {
			restoreFakeDsl();
		}
	});
});

describe('transform() — a field inside a token', () => {
	it('names a keyword the token holds as its interior part, never through a symbol a token cannot reference', () => {
		const token = { type: 'TOKEN', content: seq(choice(str('b'), { type: 'BLANK' }), str("'"), str("'")) } as any;
		const result = transform(token, { '0/0': field('byte') as Rule<'evaluate'> }) as any;
		expect(result.type).toBe('TOKEN');
		expect(result.content.members[0]).toMatchObject({
			type: 'FIELD',
			name: 'byte',
			content: { type: 'CHOICE', members: [{ type: 'STRING', value: 'b' }, { type: 'BLANK' }] }
		});
	});
});

describe('edit() inline equals the edits entry', () => {
	const FORMS: readonly (readonly [string, string, string])[] = [
		['a numeric index', '1', "k: ($) => seq($.word, ',', $.word)"],
		['a field name', 'body:', "k: ($) => field('body', $.word)"],
		['a kind match', '(word)', "k: ($) => choice(seq('(', $.word, ')'), $.word)"],
		['a quoted literal', '","', "k: ($) => seq($.word, ',', $.word)"],
		['the wildcard', '_', "k: ($) => seq($.word, ',', $.word)"],
		['the whole rule', '.', "k: ($) => seq($.word, ',', $.word)"]
	];

	it.each(FORMS)('gives %s the same body, patch sites and binding effects as the edits entry', async (_form, path, rules) => {
		const inline = await evaluateTempGrammar({ extras: '', rules }, '', { bindings: `rules: { k: ($, previous) => edit(previous, { ${JSON.stringify(path)}: field('x') }) }` });
		const keyed = await evaluateTempGrammar({ extras: '', rules }, '', { bindings: `edits: { k: { ${JSON.stringify(path)}: field('x') } }` });
		expect(inline.rules.k).toEqual(keyed.rules.k);
		expect(inline.patchSites).toEqual(keyed.patchSites);
		expect(inline.bindingEffects).toEqual(keyed.bindingEffects);
	}, 60_000);
});

describe('transform() — flat-keys describe, with no context', () => {
	it('Z7a: a flat key matching no choice arm throws outside a layer', () => {
		expect(() => transformRule(choice(sym('a'), sym('b')), { 1: fld('x', sym('y')) } as never)).toThrow(/matched no choice arm/);
	});

	it('Z7b: a flat key on a non-SEQ throws outside a layer', () => {
		expect(() => transformRule(sym('a'), { 0: fld('x', sym('y')) } as never)).toThrow(/holds no SEQ/);
	});
});
