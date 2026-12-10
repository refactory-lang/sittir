import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { transform as transformRule } from '../transform/transform.ts';
import { arm } from '../primitives/arm.ts';
import { withWireContext } from '../wire/wire.ts';
import { structuralBuilder } from '../builders.ts';
import { field } from '../primitives/field.ts';
import { variant } from '../primitives/variant.ts';
import { group } from '../primitives/group.ts';
import { flatten } from '../primitives/flatten.ts';
import { alias } from '../primitives/alias.ts';
import { refine } from '../primitives/refine.ts';
import { regex } from '../primitives/regex.ts';
import { installFakeDsl, restoreFakeDsl } from './_test-helpers.ts';

const BASE = "cls: ($) => seq('{', repeat($.meth), '}'), meth: ($) => seq(field('name', $.prop), '(', ')'), prop: () => /[a-z]+/, wrap: ($) => $.prop, wrap2: ($) => choice('a', 'b'), kw: ($) => choice('a', 'b')";

const run = (bindings: string) => evaluateTempGrammar({ extras: '', rules: BASE }, '', { bindings });

describe('a path that matches nothing is edit-site-missing, and the layer resolves', () => {
	it('Z2: an out-of-bounds index records one diagnostic, and the name: alias still applies', async () => {
		const raw = await run("edits: { meth: { 'name:': ($, m) => alias(m, $.nm), '9': ($, m) => m } }");
		expect(raw.layerDiagnostics).toEqual([expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '9' }), message: expect.stringMatching(/out of bounds/) })]);
		expect(JSON.stringify(raw.rules.meth)).toContain('"value":"nm"');
	}, 60_000);

	it('Z3: a missed default entry in a variant set is skipped without a throw, and the sited variant still applies', async () => {
		const raw = await run("edits: { kw: { '0': variant('first'), '9/0': variant('v', { default: true }) } }");
		expect(raw.layerDiagnostics).toEqual([expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '9/0' }), message: expect.stringMatching(/out of bounds/) })]);
		expect(raw.rules).toHaveProperty('kw_first');
	}, 60_000);

	it('Z5: a missed path under a matched one rolls back the copy, so the name alias still applies to _meth_cls', async () => {
		const raw = await run("edits: { cls: { '(meth)/9': ($, m) => m, '(meth)/name:': ($, m) => alias(m, $.nm) } }");
		expect(raw.layerDiagnostics).toEqual([expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '(meth)/9' }) })]);
		expect(JSON.stringify(raw.rules._meth_cls)).toContain('"value":"nm"');
	}, 60_000);

	it('Z6a: a flat key past the end of a SEQ records one out-of-bounds diagnostic in a layer', async () => {
		const raw = await run("edits: { meth: { 5: ($, m) => m } }");
		expect(raw.layerDiagnostics).toEqual([expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '5' }), message: expect.stringMatching(/out of bounds/) })]);
	}, 60_000);

	it('Z6b: a flat key that matches no choice arm records one diagnostic in a layer', async () => {
		const raw = await run("edits: { wrap2: { 1: ';' } }");
		expect(raw.layerDiagnostics).toEqual([expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '1' }), message: expect.stringMatching(/matched no choice arm/) })]);
	}, 60_000);

	it('Z6c: a flat key on a rule that holds no SEQ records one diagnostic in a layer', async () => {
		const raw = await run("edits: { wrap: { 0: ';' } }");
		expect(raw.layerDiagnostics).toEqual([expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '0' }), message: expect.stringMatching(/holds no SEQ/) })]);
	}, 60_000);

	it('Z8: an inline edit in a layer rule callback records one diagnostic', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: BASE }, '', {
			bindings: "rules: { meth: ($, prev) => edit(prev, { '9': ($, m) => m }) }"
		});
		expect(raw.layerDiagnostics).toEqual([expect.objectContaining({ code: 'edit-site-missing' })]);
		expect(raw.layerDiagnostics).toHaveLength(1);
	}, 60_000);
});

describe('arm.default whose parent path is missing, outside the evaluator', () => {
	it('Z4: records exactly one edit-site-missing naming the parent path, and does not throw out of the context', () => {
		const rule = { type: 'SEQ', members: [{ type: 'SYMBOL', name: 'a' }, { type: 'SYMBOL', name: 'b' }] };
		const { ctx } = withWireContext(null, (context) => {
			Object.assign(context, { layer: { name: 'top', depth: 1, diagnostics: [], narrows: [], leads: [], renames: [], merges: [] } });
			return transformRule(rule as never, { '(zzz)/0': arm.default } as never);
		});
		expect((ctx.layer as unknown as { diagnostics: unknown[] }).diagnostics).toEqual([
			expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '(zzz)/0' }), message: expect.stringMatching(/matched zero occurrences/) })
		]);
	});
});

describe('a field or an annotation on the blank arm of an optional is edit-site-missing, and a wildcard leaves the blank', () => {
	const OPTIONAL = "opt: ($) => optional($.prop), prop: () => /[a-z]+/";
	const runOptional = (bindings: string) => evaluateTempGrammar({ extras: '', rules: OPTIONAL }, '', { bindings });

	it('reports an index naming the blank in a layer', async () => {
		const raw = await runOptional("edits: { opt: { '-1': field('payload') } }");
		expect(raw.layerDiagnostics).toEqual([expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '-1' }), message: expect.stringMatching(/BLANK/) })]);
		expect(JSON.stringify(raw.rules.opt)).not.toContain('payload');
	}, 60_000);

	it('fields the content under a wildcard and leaves the blank unchanged in a layer', async () => {
		const raw = await runOptional("edits: { opt: { '_': field('payload') } }");
		expect(raw.layerDiagnostics ?? []).toEqual([]);
		expect(raw.rules.opt).toEqual(expect.objectContaining({ type: 'OPTIONAL', content: expect.objectContaining({ type: 'FIELD', name: 'payload', content: expect.objectContaining({ type: 'SYMBOL', name: 'prop' }) }) }));
	}, 60_000);

	it('reports a variant naming the blank in a layer, and keeps the variant on the content', async () => {
		const raw = await runOptional("edits: { opt: [{ '0': variant('present') }, { '-1': variant('absent') }] }");
		expect(raw.layerDiagnostics).toEqual([
			expect.objectContaining({ code: 'variant-names-no-kind', message: expect.stringMatching(/variant\('present'\) at '0'/) }),
			expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '-1' }), message: expect.stringMatching(/variant\('absent'\) names a BLANK/) })
		]);
		expect(raw.rules.opt).toEqual(expect.objectContaining({ type: 'OPTIONAL', content: expect.objectContaining({ annotations: expect.objectContaining({ variant: 'present' }) }) }));
	}, 60_000);

	describe('over the shape tree-sitter builds', () => {
		beforeAll(() => installFakeDsl());
		afterAll(() => restoreFakeDsl());
		const optional = () => structuralBuilder.optional(structuralBuilder.symbol('a'));
		const inLayer = (patches: Record<string, unknown>) =>
			withWireContext('opt', (context) => {
				Object.assign(context, { layer: { name: 'top', depth: 1, diagnostics: [], narrows: [], leads: [], renames: [], merges: [] } });
				return transformRule(optional() as never, patches as never);
			});

		it('reports an index naming the blank', () => {
			const { ctx } = inLayer({ '-1': field('payload') });
			expect((ctx.layer as unknown as { diagnostics: unknown[] }).diagnostics).toEqual([
				expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '-1' }), message: expect.stringMatching(/BLANK/) })
			]);
		});

		it('refuses a refine at the blank arm as an entry that applies only at the rule itself', () => {
			const { ctx } = inLayer({ '-1': refine({ bare: { '.': 'x' } }) });
			expect((ctx.layer as unknown as { diagnostics: unknown[] }).diagnostics).toEqual([expect.objectContaining({ code: 'edit-entry-invalid', details: expect.objectContaining({ path: '-1' }) })]);
		});

		it('puts a replacement value in the blank', () => {
			const { result, ctx } = inLayer({ '-1': { type: 'STRING', value: ';' } });
			expect((ctx.layer as unknown as { diagnostics: unknown[] }).diagnostics).toEqual([]);
			expect(result).toEqual(expect.objectContaining({ members: [expect.objectContaining({ type: 'SYMBOL', name: 'a' }), { type: 'STRING', value: ';' }] }));
		});

		it('fields the content under a wildcard and leaves the blank unchanged', () => {
			const { result, ctx } = inLayer({ _: field('payload') });
			expect((ctx.layer as unknown as { diagnostics: unknown[] }).diagnostics).toEqual([]);
			expect(result).toEqual(expect.objectContaining({ members: [expect.objectContaining({ type: 'FIELD', name: 'payload' }), { type: 'BLANK' }] }));
		});

		it.each([
			['variant', variant('absent'), /variant\('absent'\) names a BLANK/],
			['arm.default', arm.default, /default\(\) names a BLANK/],
			['group', group(), /group\(\) names a BLANK/],
			['flatten', flatten(), /flatten\(\) names a BLANK/],
			['alias', alias('absent'), /alias\('absent'\) names a BLANK/],
			['regex', regex(/x/), /regex\(\) names a BLANK/]
		])('reports %s naming the blank', (_, patch, message) => {
			const { ctx } = inLayer({ '-1': patch });
			expect((ctx.layer as unknown as { diagnostics: unknown[] }).diagnostics).toEqual([
				expect.objectContaining({ code: 'edit-site-missing', details: expect.objectContaining({ path: '-1' }), message: expect.stringMatching(message) })
			]);
		});
	});
});
