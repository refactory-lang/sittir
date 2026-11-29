/**
 * transform-hoist.test.ts — unit coverage for tryHoistSiblingVariants.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { transform, withDirectVariants } from '../transform/transform.ts';
import { variant } from '../primitives/variant.ts';
import { withWireContext } from '../wire/wire.ts';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';

describe('tryHoistSiblingVariants (via transform)', () => {
	beforeAll(() => installFakeDsl());
	afterAll(() => restoreFakeDsl());

	it('hoists sibling variants through a parent prec wrapper and registers them as self-conflicts', () => {
		const { result: patched, ctx } = withWireContext('demo', () => {
			const g = globalThis as any;
			const original = g.prec.left(
				2,
				g.seq(
					{ type: 'STRING', value: '[' } as any,
					g.choice({ type: 'BLANK' } as any, g.repeat({ type: 'SYMBOL', name: 'X' } as any)),
					{ type: 'STRING', value: ']' } as any
				)
			);
			return transform(original, {
				'1/0': variant('empty'),
				'1/1': variant('list')
			}) as any;
		});

		expect(patched.type).toBe('CHOICE');
		expect(patched.members).toHaveLength(2);
		expect(patched.members[0].type).toBe('SYMBOL');
		expect(patched.members[0].name).toBe('demo_empty');
		expect(patched.members[1].type).toBe('SYMBOL');
		expect(patched.members[1].name).toBe('demo_list');

		expect(ctx.deposits.has('demo_empty')).toBe(true);
		expect(ctx.deposits.has('demo_list')).toBe(true);
		const emptyBody: any = ctx.deposits.get('demo_empty');
		expect(emptyBody.type).toBe('PREC_LEFT');
		expect(emptyBody.value).toBe(2);

	});

	it('hoists non-empty sibling variants whole-arm too: each variant carries the scaffolding and the parent is a pure choice', () => {
		const { ctx, result } = withWireContext('nonempty', () => {
			const g = globalThis as any;
			const original = g.seq(
				{ type: 'STRING', value: '(' } as any,
				g.choice({ type: 'SYMBOL', name: 'X' } as any, { type: 'SYMBOL', name: 'Y' } as any),
				{ type: 'STRING', value: ')' } as any
			);
			return transform(original, {
				'1/0': variant('x'),
				'1/1': variant('y')
			});
		});
		expect([...ctx.deposits.keys()].sort()).toEqual(['nonempty_x', 'nonempty_y']);
		const x = ctx.deposits.get('nonempty_x') as unknown as { type: string; members: { type: string; value?: string; name?: string }[] };
		expect(x.type).toBe('SEQ');
		expect(x.members.map((m) => m.value ?? m.name)).toEqual(['(', 'X', ')']);
		expect((result as { type: string }).type).toBe('CHOICE');
	});

	describe('a variant inside a choice arm', () => {
		const armed = (g: any): unknown =>
			g.choice(
				g.seq({ type: 'SYMBOL', name: 'S' }, g.choice(g.seq({ type: 'STRING', value: '..=' }, { type: 'SYMBOL', name: 'E' }), { type: 'STRING', value: '..' })),
				g.seq({ type: 'STRING', value: '..' }, { type: 'SYMBOL', name: 'E' })
			);
		const texts = (rule: any): unknown[] => (rule.members ?? [rule]).flatMap((m: any) => (m.type === 'SEQ' || m.type === 'CHOICE' ? texts(m) : [m.value ?? m.name]));

		it("takes the arm's sequence when the arm has no variant of its own", () => {
			const { ctx, result } = withWireContext('range', () =>
				transform(armed(globalThis) as never, { '0/1/0': variant('bounded'), '0/1/1': variant('lower'), '1': variant('upper') })
			);
			expect((result as any).members.map((m: any) => m.name)).toEqual(['range_bounded', 'range_lower', 'range_upper']);
			expect(texts(ctx.deposits.get('range_bounded'))).toEqual(['S', '..=', 'E']);
			expect((ctx.deposits.get('range_bounded') as any).members.map((m: any) => m.type)).toEqual(['SYMBOL', 'STRING', 'SYMBOL']);
			expect(texts(ctx.deposits.get('range_lower'))).toEqual(['S', '..']);
			expect(texts(ctx.deposits.get('range_upper'))).toEqual(['..', 'E']);
		});

		it('keeps the nesting when a later patch set names the arm', () => {
			const { ctx, result } = withWireContext('range', () =>
				transform(armed(globalThis) as never, { '0/1/0': variant('inner'), '0/1/1': variant('bare') }, { '0': variant('outer'), '1': variant('upper') })
			);
			expect((result as any).members.map((m: any) => m.name)).toEqual(['range_outer', 'range_upper']);
			expect(texts(ctx.deposits.get('range_outer'))).toEqual(['S', 'range_inner', 'range_bare']);
		});

		it('keeps the nesting when an inline label names the arm', () => {
			const { ctx, result } = withWireContext('range', () => {
				const g = globalThis as any;
				const outer = g.seq({ type: 'SYMBOL', name: 'S' }, g.choice(g.seq({ type: 'STRING', value: '..=' }, { type: 'SYMBOL', name: 'E' }), { type: 'STRING', value: '..' }));
				const upper = g.seq({ type: 'STRING', value: '..' }, { type: 'SYMBOL', name: 'E' });
				return withDirectVariants(g.choice(variant('outer', outer), variant('upper', upper)), { '0/1/0': variant('inner'), '0/1/1': variant('bare') });
			});
			expect((result as any).members.map((m: any) => m.name)).toEqual(['range_outer', 'range_upper']);
			expect(texts(ctx.deposits.get('range_outer'))).toEqual(['S', 'range_inner', 'range_bare']);
			expect(texts(ctx.deposits.get('range_upper'))).toEqual(['..', 'E']);
		});
	});

	it('carries an unnamed arm that enrich already lifted: the lift keeps its name and takes the scaffolding', () => {
		const liftedArm = Object.freeze({ type: 'SEQ', members: Object.freeze([{ type: 'STRING', value: '=' }, { type: 'SYMBOL', name: 'Y' }]) });
		const baseRules = Object.freeze({ _lifted_arm: liftedArm });
		const { ctx, result } = withWireContext('lifted', () => {
			const g = globalThis as any;
			const liftArm = {
				type: 'ALIAS',
				content: { type: 'SYMBOL', name: '_lifted_arm', metadata: { symbolSource: 'group-lift' } },
				named: true,
				value: 'lifted_arm'
			};
			const original = g.seq(
				{ type: 'STRING', value: '[' } as any,
				g.choice({ type: 'SEQ', members: [{ type: 'STRING', value: ':' }, { type: 'SYMBOL', name: 'X' }] } as any, liftArm as any),
				{ type: 'STRING', value: ']' } as any
			);
			return transform(original, { '1/0': variant('x') });
		}, Object.freeze({ grammar: Object.freeze({ rules: baseRules }) }));
		expect([...ctx.deposits.keys()]).toEqual(['lifted_x']);
		const lift = ctx.liftBodies.get('_lifted_arm') as unknown as { members: { type: string; value?: string; name?: string }[] };
		expect(lift.members.map((m) => m.value ?? m.name ?? m.type)).toEqual(['[', 'SEQ', ']']);
		expect((result as unknown as { type: string; members: { name?: string; value?: string }[] }).members.map((m) => m.name ?? m.value)).toEqual([
			'lifted_x',
			'lifted_arm'
		]);
		expect(baseRules._lifted_arm).toBe(liftedArm);
	});

	it('keeps the per-arm form when an unnamed arm has no enrich lift to carry it', () => {
		const { result } = withWireContext('bare', () => {
			const g = globalThis as any;
			const original = g.seq(
				{ type: 'STRING', value: '[' } as any,
				g.choice({ type: 'SEQ', members: [{ type: 'STRING', value: ':' }, { type: 'SYMBOL', name: 'X' }] } as any, { type: 'BLANK' } as any),
				{ type: 'STRING', value: ']' } as any
			);
			return transform(original, { '1/0': variant('x') });
		});
		expect((result as { type: string }).type).toBe('SEQ');
	});

	describe('variants of a choice under optional()', () => {
		const refRule = (g: any, optionalOf: (content: unknown) => unknown) =>
			g.seq(
				{ type: 'STRING', value: '&' },
				optionalOf(
					g.choice(
						g.seq({ type: 'STRING', value: 'raw' }, { type: 'STRING', value: 'const' }),
						g.seq({ type: 'STRING', value: 'raw' }, { type: 'SYMBOL', name: 'mutable_specifier' })
					)
				),
				g.field('value', { type: 'SYMBOL', name: 'expression' })
			);
		const armPatches = { '1/0/0': variant('raw_const'), '1/0/1': variant('raw_mut') };
		const bodyTokens = (body: any): string[] =>
			body.members.map((m: any) => m.value ?? m.name ?? (m.type === 'SEQ' ? m.members.map((x: any) => x.value ?? x.name).join(' ') : m.type));

		it('mints the parent without the optional as the default bare variant', () => {
			const { result, ctx } = withWireContext('ref', () => {
				const g = globalThis as any;
				return transform(refRule(g, g.optional), armPatches) as any;
			});
			expect(result.type).toBe('CHOICE');
			expect(result.members.map((m: any) => [m.name, m.annotations?.variant])).toEqual([
				['ref_raw_const', 'raw_const'],
				['ref_raw_mut', 'raw_mut'],
				['ref_bare', 'bare']
			]);
			expect(bodyTokens(ctx.deposits.get('ref_bare'))).toEqual(['&', 'value']);
			expect(bodyTokens(ctx.deposits.get('ref_raw_const'))).toEqual(['&', 'raw const', 'value']);
		});

		it('names the absent variant from variant(name, { absent: true }) on the optional', () => {
			const { ctx } = withWireContext('ref', () => {
				const g = globalThis as any;
				return transform(refRule(g, g.optional), { ...armPatches, '1': variant('plain', { absent: true }) });
			});
			expect([...ctx.deposits.keys()].sort()).toEqual(['ref_plain', 'ref_raw_const', 'ref_raw_mut']);
		});

		it('treats tree-sitter\'s choice(x, blank) spelling of optional the same way', () => {
			const { ctx } = withWireContext('ref', () => {
				const g = globalThis as any;
				return transform(refRule(g, (content) => g.choice(content, { type: 'BLANK' })), armPatches);
			});
			expect([...ctx.deposits.keys()].sort()).toEqual(['ref_bare', 'ref_raw_const', 'ref_raw_mut']);
		});

		it('throws when an absent variant is declared but the siblings cannot hoist', () => {
			expect(() =>
				withWireContext('ref', () => {
					const g = globalThis as any;
					return transform(refRule(g, g.optional), { '1/0/0': variant('raw_const'), '1': variant('plain', { absent: true }) });
				})
			).toThrow(/absent case only exists when the sibling variants hoist/);
		});

		it('keeps a named default and an absent default both, for the ir surface to refuse', () => {
			const { result } = withWireContext('ref', () => {
				const g = globalThis as any;
				return transform(refRule(g, g.optional), {
					'1/0/0': variant('raw_const', { default: true }),
					'1/0/1': variant('raw_mut'),
					'1': variant('plain', { absent: true, default: true })
				}) as any;
			});
			expect(result.members.map((m: any) => [m.name, m.annotations?.default === true])).toEqual([
				['ref_raw_const', true],
				['ref_raw_mut', false],
				['ref_plain', true]
			]);
		});
	});

	describe('variants of a choice under field()', () => {
		const usingRule = (g: any) =>
			g.seq(
				g.field('kind', g.choice({ type: 'STRING', value: 'using' }, g.seq({ type: 'STRING', value: 'await' }, { type: 'STRING', value: 'using' }))),
				g.field('declarator', { type: 'SYMBOL', name: 'variable_declarator' }),
				{ type: 'STRING', value: ';' }
			);
		const shape = (rule: any): unknown =>
			rule.type === 'FIELD' ? { [rule.name]: shape(rule.content) } : rule.type === 'SEQ' ? rule.members.map(shape) : (rule.value ?? rule.name);
		const variants = { 'kind:/0': variant('plain', { default: true }), 'kind:/1': variant('await') };

		it('hoists the choice the field holds, addressed by the field name, and keeps the field around each arm', () => {
			const { result, ctx } = withWireContext('using_declaration', () => {
				const g = globalThis as any;
				return transform(usingRule(g), variants) as any;
			});
			expect(result.type).toBe('CHOICE');
			expect(result.members.map((m: any) => [m.name, m.annotations?.variant])).toEqual([
				['using_declaration_plain', 'plain'],
				['using_declaration_await', 'await']
			]);
			expect(shape(ctx.deposits.get('using_declaration_plain'))).toEqual([{ kind: 'using' }, { declarator: 'variable_declarator' }, ';']);
			expect(shape(ctx.deposits.get('using_declaration_await'))).toEqual([{ kind: ['await', 'using'] }, { declarator: 'variable_declarator' }, ';']);
		});

		it('keeps the per-arm form when the field sits under anything but sequences', () => {
			const { result, ctx } = withWireContext('using_declaration', () => {
				const g = globalThis as any;
				return transform(g.seq({ type: 'STRING', value: '(' }, g.repeat(usingRule(g)), { type: 'STRING', value: ')' }), variants) as any;
			});
			expect(result.type).toBe('SEQ');
			expect(shape(ctx.deposits.get('using_declaration_await'))).toEqual(['await', 'using']);
		});

		it('hoists through a field nested in an inner sequence, keeping the inner sequence', () => {
			const { result, ctx } = withWireContext('for_header_using_kind', () => {
				const g = globalThis as any;
				return transform(g.seq({ type: 'STRING', value: '(' }, usingRule(g), { type: 'STRING', value: ')' }), variants) as any;
			});
			expect(result.type).toBe('CHOICE');
			expect(result.members.map((m: any) => [m.name, m.annotations?.variant, m.annotations?.default === true])).toEqual([
				['for_header_using_kind_plain', 'plain', true],
				['for_header_using_kind_await', 'await', false]
			]);
			expect(shape(ctx.deposits.get('for_header_using_kind_plain'))).toEqual(['(', [{ kind: 'using' }, { declarator: 'variable_declarator' }, ';'], ')']);
			expect(shape(ctx.deposits.get('for_header_using_kind_await'))).toEqual(['(', [{ kind: ['await', 'using'] }, { declarator: 'variable_declarator' }, ';'], ')']);
		});

		it('keeps two declared defaults both, for the ir surface to refuse', () => {
			const { result } = withWireContext('using_declaration', () => {
				const g = globalThis as any;
				return transform(usingRule(g), { 'kind:/0': variant('plain', { default: true }), 'kind:/1': variant('await', { default: true }) }) as any;
			});
			expect(result.members.map((m: any) => [m.name, m.annotations?.default === true])).toEqual([
				['using_declaration_plain', true],
				['using_declaration_await', true]
			]);
		});
	});

	it('bails on mixed choice positions (variants at different choicePos)', () => {
		const { ctx } = withWireContext('mixed', () => {
			const g = globalThis as any;
			// Bare `SYMBOL` arms (no anonymous token) are unmaterializable
			// (`variantBranchIsUnmaterializable`) and deposit nothing; use a
			// SEQ-with-literal arm shape at each targeted position so the
			// mint actually fires.
			const original = g.seq(
				g.choice(
					{
						type: 'SEQ',
						members: [
							{ type: 'STRING', value: '=' },
							{ type: 'SYMBOL', name: 'A' }
						]
					} as any,
					{
						type: 'SEQ',
						members: [
							{ type: 'STRING', value: ':' },
							{ type: 'SYMBOL', name: 'B' }
						]
					} as any
				),
				{ type: 'STRING', value: '|' } as any,
				g.choice(
					{
						type: 'SEQ',
						members: [
							{ type: 'STRING', value: '+' },
							{ type: 'SYMBOL', name: 'C' }
						]
					} as any,
					{
						type: 'SEQ',
						members: [
							{ type: 'STRING', value: '-' },
							{ type: 'SYMBOL', name: 'D' }
						]
					} as any
				)
			);
			transform(original, {
				'0/0': variant('left_a'),
				'2/0': variant('right_c')
			});
		});
		expect([...ctx.deposits.keys()].sort()).toEqual(['mixed_left_a', 'mixed_right_c']);
	});

	describe('sibling variants at a choice under a prec inside the sequence', () => {
		const sym = (name: string): any => ({ type: 'SYMBOL', name });
		const str = (value: string): any => ({ type: 'STRING', value });
		const shape = (rule: any): unknown =>
			rule.type === 'SEQ' || rule.type === 'CHOICE'
				? [rule.type, ...rule.members.map(shape)]
				: 'content' in rule
					? [rule.type, ...(rule.value === undefined ? [] : [rule.value]), ...(rule.name === undefined ? [] : [rule.name]), shape(rule.content)]
					: (rule.name ?? rule.value ?? rule.type);
		const fnType = (g: any, fnArm: any): any =>
			g.seq(g.optional(sym('L')), g.prec(15, g.seq(g.choice(g.field('trait', sym('T')), fnArm), g.field('parameters', sym('P')))), g.optional(sym('R')));

		it('hoists each variant to the whole production, keeping the prec around the inner sequence', () => {
			const { ctx, result } = withWireContext('fn_type', () => {
				const g = globalThis as any;
				return transform(fnType(g, g.seq(g.optional(sym('M')), str('fn'))), { '1/0/0': variant('trait_form'), '1/0/1': variant('fn_form') }) as any;
			});
			expect(result.type).toBe('CHOICE');
			expect(result.members.map((m: any) => m.name)).toEqual(['fn_type_trait_form', 'fn_type_fn_form']);
			expect(shape(ctx.deposits.get('fn_type_trait_form'))).toEqual(['SEQ', ['OPTIONAL', 'L'], ['PREC', 15, ['SEQ', ['FIELD', 'trait', 'T'], ['FIELD', 'parameters', 'P']]], ['OPTIONAL', 'R']]);
			expect(shape(ctx.deposits.get('fn_type_fn_form'))).toEqual(['SEQ', ['OPTIONAL', 'L'], ['PREC', 15, ['SEQ', ['SEQ', ['OPTIONAL', 'M'], 'fn'], ['FIELD', 'parameters', 'P']]], ['OPTIONAL', 'R']]);
		});

		it("drops an arm's own prec equal to the one the hoist rebuilds, and keeps one that differs", () => {
			const { ctx } = withWireContext('fn_type', () => {
				const g = globalThis as any;
				return transform(fnType(g, g.prec(15, g.seq(g.optional(sym('M')), str('fn')))), { '1/0/0': variant('trait_form'), '1/0/1': variant('fn_form') }) as any;
			});
			expect(shape(ctx.deposits.get('fn_type_fn_form'))).toEqual(['SEQ', ['OPTIONAL', 'L'], ['PREC', 15, ['SEQ', ['SEQ', ['OPTIONAL', 'M'], 'fn'], ['FIELD', 'parameters', 'P']]], ['OPTIONAL', 'R']]);
			const { ctx: kept } = withWireContext('fn_type', () => {
				const g = globalThis as any;
				return transform(fnType(g, g.prec(3, g.seq(g.optional(sym('M')), str('fn')))), { '1/0/0': variant('trait_form'), '1/0/1': variant('fn_form') }) as any;
			});
			expect(shape(kept.deposits.get('fn_type_fn_form'))).toEqual(['SEQ', ['OPTIONAL', 'L'], ['PREC', 15, ['SEQ', ['PREC', 3, ['SEQ', ['OPTIONAL', 'M'], 'fn']], ['FIELD', 'parameters', 'P']]], ['OPTIONAL', 'R']]);
		});

		const nested = (g: any, outer: (r: any) => any, inner: (r: any) => any, fnArm: any): any =>
			g.seq(g.optional(sym('L')), outer(g.seq(sym('A'), inner(g.seq(g.choice(g.field('trait', sym('T')), fnArm), g.field('parameters', sym('P')))))));
		const fnFormOf = (outer: (g: any) => (r: any) => any, inner: (g: any) => (r: any) => any, arm: (g: any) => (r: any) => any): unknown => {
			const { ctx } = withWireContext('fn_type', () => {
				const g = globalThis as any;
				return transform(nested(g, outer(g), inner(g), arm(g)(g.seq(g.optional(sym('M')), str('fn')))), { '1/1/0/0': variant('trait_form'), '1/1/0/1': variant('fn_form') }) as any;
			});
			const form = ctx.deposits.get('fn_type_fn_form') as any;
			return shape(form.members[1].content.members[1].content.members[0]);
		};
		const armBody = ['SEQ', ['OPTIONAL', 'M'], 'fn'];

		it("keeps an arm's prec that a nearer enclosing prec overrides, even when a farther one matches it", () => {
			expect(fnFormOf((g) => (r) => g.prec(5, r), (g) => (r) => g.prec(1, r), (g) => (r) => g.prec(5, r))).toEqual(['PREC', 5, armBody]);
			expect(fnFormOf((g) => (r) => g.prec(1, r), (g) => (r) => g.prec(5, r), (g) => (r) => g.prec(5, r))).toEqual(armBody);
		});

		it("keeps an arm's associativity that a nearer enclosing one overrides", () => {
			expect(
				fnFormOf((g) => (r) => g.prec.left(2, r), (g) => (r) => g.prec.right(2, r), (g) => (r) => g.prec.left(2, r))
			).toEqual(['PREC_LEFT', 2, armBody]);
			expect(fnFormOf((g) => (r) => g.prec.right(2, r), (g) => (r) => g.prec.left(2, r), (g) => (r) => g.prec.left(2, r))).toEqual(armBody);
		});

		it("keeps an arm's plain prec whose value a nearer enclosing associativity wrapper overrides", () => {
			expect(fnFormOf((g) => (r) => g.prec(5, r), (g) => (r) => g.prec.left(1, r), (g) => (r) => g.prec(5, r))).toEqual(['PREC', 5, armBody]);
			expect(fnFormOf((g) => (r) => g.prec(1, r), (g) => (r) => g.prec.left(5, r), (g) => (r) => g.prec(5, r))).toEqual(armBody);
		});
	});
});
