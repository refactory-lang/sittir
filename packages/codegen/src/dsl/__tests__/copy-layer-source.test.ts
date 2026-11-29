import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';
import { writeSittirGrammarPackage } from '../../__tests__/helpers/sittir-grammar.ts';
import { unverifiedRuleNames } from '../../compiler/diagnostics/rule-causes.ts';
import { NO_FILE_TYPES } from '../../compiler/upstream-file-types.ts';
import { EMPTY_CONFLICT_RESOLUTIONS } from '../conflict-resolutions.ts';
import { evaluate } from '../evaluate.ts';
import { GRAMMAR_ENTRY } from '../../grammars.ts';

const RULES = "src: ($) => seq('(', $.word, ')'), owner: ($) => seq('a', $.word), other: ($) => seq('b', $.word)";

const inner = { type: 'FIELD', name: 'inner', content: { type: 'SYMBOL', name: 'word' } };

async function evaluateLayers(upstreamRules: string, first: string, ...later: readonly string[]): Promise<Awaited<ReturnType<typeof evaluate>>> {
	const dir = mkdtempSync(join(tmpdir(), 'sittir-layers-'));
	const dsl = (file: string) => JSON.stringify(resolve(__dirname, '..', file));
	try {
		const base = join(dir, 'base.js');
		writeFileSync(base, `module.exports = grammar({ name: 'demo', extras: () => [], rules: { source: ($) => repeat($.src), ${upstreamRules} } });\n`);
		writeSittirGrammarPackage(dir, base, 'demo', first, EMPTY_CONFLICT_RESOLUTIONS);
		let below = GRAMMAR_ENTRY;
		for (const [index, config] of later.entries()) {
			const file = `layer${index + 2}.ts`;
			writeFileSync(
				join(dir, file),
				`import below from './${below}';\nimport { enrich, wire, copy, regex } from ${dsl('index.ts')};\nimport { rename } from ${dsl('dsl-authoring.ts')};\nexport default grammar(enrich(below), wire({ ${config} }));\n`
			);
			below = file;
		}
		return await evaluate(join(dir, below), NO_FILE_TYPES);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe('a copy reads its source as the layer leaves it', () => {
	it('gives a copy the body an edit in the same layer adds to its source', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', {
			bindings: "edits: { src: { '1': field('inner') } }, rules: { cp: ($) => copy('src') }"
		});
		expect(raw.rules._src_cp).toMatchObject({ type: 'SEQ', members: [{ type: 'STRING', value: '(' }, inner, { type: 'STRING', value: ')' }] });
	}, 60_000);

	it('gives the copy the edited body even when the source rule is defined later in the layer', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', {
			bindings: "edits: { src: { '1': field('inner') } }, rules: { cp: ($) => copy('src'), src: ($) => seq('(', $.word, ')') }"
		});
		expect(raw.rules._src_cp).toMatchObject({ type: 'SEQ', members: [{ type: 'STRING', value: '(' }, inner, { type: 'STRING', value: ')' }] });
	}, 60_000);
});

describe('copy.base reads the source as upstream gave it', () => {
	const base = {
		type: 'SEQ',
		members: [{ type: 'STRING', value: '(' }, { type: 'FIELD', name: 'word', content: { type: 'SYMBOL', name: 'word' } }, { type: 'STRING', value: ')' }]
	};

	it('takes none of the edits and none of the redefinition of its source', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', {
			bindings: "edits: { src: { '1': field('inner') } }, rules: { cp: ($) => copy.base('src'), src: ($) => seq('[', $.word, ']') }"
		});
		expect(raw.rules._src_cp).toMatchObject(base);
	}, 60_000);

	it('takes an edit written on the copy, at the paths of the base body', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', {
			bindings: "rules: { cp: ($) => edit(copy.base('src'), { '1': field('inner') }), src: ($) => seq('[', $.word, ']') }"
		});
		expect(raw.rules._src_cp).toMatchObject({ type: 'SEQ', members: [{ type: 'STRING', value: '(' }, inner, { type: 'STRING', value: ')' }] });
	}, 60_000);

	it('refuses a source with no upstream rule as edit-entry-invalid', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', {
			bindings: "rules: { helper: ($) => seq('h', $.word), cp: ($) => copy.base('helper') }"
		});
		expect(raw.layerDiagnostics ?? []).toContainEqual(expect.objectContaining({ code: 'edit-entry-invalid', ownerKind: 'cp', details: { kind: 'cp', source: 'helper' } }));
	}, 60_000);

	it.each([
		['copy, then copy.base', "seq(copy('src'), copy.base('src'))"],
		['copy.base, then copy', "seq(copy.base('src'), copy('src'))"]
	])('is another copy than copy of the same source inside one replacing function too (%s)', async (_order, body) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', { bindings: `edits: { owner: { '1': () => ${body} } }` });
		expect(raw.layerDiagnostics ?? []).toContainEqual(expect.objectContaining({ code: 'rule-name-taken', ownerKind: 'owner' }));
	}, 60_000);

	it.each([['copy'], ['copy.base']])('is the same copy when a path reaches a %s again, so the path edits it without a collision', async (made) => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', {
			bindings: `rules: { owner: ($) => { const c = ${made}('src'); return edit(seq(c, c), { '(src)/0': ($, member) => member }); } }`
		});
		expect((raw.layerDiagnostics ?? []).filter((d) => d.code === 'rule-name-taken')).toEqual([]);
		expect(raw.rules._src_owner).toBeDefined();
	}, 60_000);

	it('is another copy than copy of the same source, so the two cannot share a context', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', {
			bindings: "rules: { cp: ($) => seq(copy('src'), copy.base('src')) }"
		});
		expect(raw.layerDiagnostics ?? []).toContainEqual(expect.objectContaining({ code: 'rule-name-taken', ownerKind: 'cp' }));
	}, 60_000);
});

describe('the enriched upstream is taken before any redefinition and with no edits', () => {
	const TOKEN_RULES = `${RULES}, tok: () => token(/[a-z]+/)`;
	const letters = { type: 'TOKEN', content: { type: 'PATTERN', value: '[a-z]+' } };
	const redefined = "rules: { tok: reauthored('alias-shape', ($) => token(/[0-9]+/)) }";

	it('gives copy.base the upstream token, not its redefinition', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: TOKEN_RULES }, redefined, { bindings: "rules: { cp: ($) => copy.base('tok') }" });
		expect(raw.rules._tok_cp).toMatchObject(letters);
	}, 60_000);

	it('refuses copy.base whose body reaches a rule enrich minted upstream that the redefinition dropped', async () => {
		const rules = `${RULES}, tok: () => token(choice('a', /[0-9]+/))`;
		const raw = await evaluateTempGrammar({ extras: '', rules }, "rules: { tok: reauthored('alias-shape', () => token('a')) }", { bindings: "rules: { cp: ($) => copy.base('tok') }" });
		expect(raw.layerDiagnostics ?? []).toContainEqual(
			expect.objectContaining({ code: 'edit-entry-invalid', ownerKind: 'cp', details: expect.objectContaining({ kind: 'cp', source: 'tok', mint: expect.stringMatching(/^tok_arm[12]$/) }) })
		);
	}, 60_000);

	it('refuses copy.base whose body reaches a mint the layer redefines with other pattern flags', async () => {
		const raw = await evaluateLayers("src: ($) => seq('w', /[a-z]+/)", '', "rules: { cp: ($) => copy.base('src'), src_text: () => /[a-z]+/i }");
		expect(raw.layerDiagnostics ?? []).toContainEqual(expect.objectContaining({ code: 'edit-entry-invalid', ownerKind: 'cp', details: expect.objectContaining({ kind: 'cp', source: 'src', mint: 'src_text' }) }));
	}, 60_000);

	it('copies a body reaching rules enrich minted upstream when the grammar keeps them as upstream has them', async () => {
		const rules = `${RULES}, tok: () => token(choice('a', /[0-9]+/))`;
		const raw = await evaluateTempGrammar({ extras: '', rules }, '', { bindings: "rules: { cp: ($) => copy.base('tok') }" });
		expect((raw.layerDiagnostics ?? []).filter((d) => d.code === 'edit-entry-invalid')).toEqual([]);
		expect(raw.rules._tok_cp).toMatchObject({ type: 'CHOICE', members: [{ type: 'SYMBOL', name: 'tok_arm1' }, { type: 'SYMBOL', name: 'tok_arm2' }] });
		expect(raw.rules.tok_arm1).toBeDefined();
		expect(raw.rules.tok_arm2).toBeDefined();
	}, 60_000);

	it('refuses copy.base whose body reaches a mint the same layer edits after the copy, and keeps the edit', async () => {
		const raw = await evaluateLayers("src: ($) => seq('w', /[a-z]+/)", '', "rules: { cp: ($) => copy.base('src') }, edits: { src: { '1': regex(/[A-Z]+/) } }");
		expect(Object.values(raw.rules).some((body) => JSON.stringify(body).includes('[A-Z]+'))).toBe(true);
		expect(raw.layerDiagnostics ?? []).toContainEqual(expect.objectContaining({ code: 'edit-entry-invalid', ownerKind: 'cp', details: expect.objectContaining({ kind: 'cp', source: 'src' }) }));
	}, 60_000);

	it('fails the regrouping proof for a redefinition that changes the language of a token, which stays counted', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: TOKEN_RULES }, redefined);
		expect(raw.stages?.enriched.grammar.rules.tok).toMatchObject(letters);
		expect(raw.regroupings?.tok).toBe(false);
		expect(unverifiedRuleNames(raw)).toContain('tok');
	}, 60_000);

	it('gives copy.base in a later layer the upstream body when the first layer only declares groups', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: "src: ($) => seq('a', 'b')" }, "groups: { pair: ($) => seq('a', 'b') }", { bindings: "rules: { cp: ($) => copy.base('src') }" });
		expect(raw.rules._src_cp).toMatchObject({ type: 'SEQ', members: [{ type: 'STRING', value: 'a' }, { type: 'STRING', value: 'b' }] });
	}, 60_000);

	it('gives copy.base in a later layer the references an earlier layer renamed, under their new names', async () => {
		const raw = await evaluateLayers(`${RULES}, word: ($) => seq('w', /[a-z]+/)`, '', "edits: { word: { '.': rename('identifier') } }", "rules: { cp: ($) => copy.base('src') }");
		expect(raw.rules._src_cp).toMatchObject({
			type: 'SEQ',
			members: [{ type: 'STRING', value: '(' }, { type: 'FIELD', name: 'word', content: { type: 'SYMBOL', name: 'identifier' } }, { type: 'STRING', value: ')' }]
		});
	}, 60_000);

	describe('when a later layer renames a rule onto the name of a mint the redefinition dropped', () => {
		const rules = `${RULES}, word: ($) => seq('w', /[a-z]+/), tok: () => token(choice('a', /[0-9]+/))`;
		const first = "rules: { tok: reauthored('alias-shape', () => token('a')) }";
		const renamed = "edits: { word: { '.': rename('tok_arm1') } }";

		it('gives copy.base of that name the renamed rule', async () => {
			const raw = await evaluateLayers(rules, first, renamed, "rules: { cp: ($) => copy.base('tok_arm1') }");
			expect((raw.layerDiagnostics ?? []).filter((d) => d.code === 'edit-entry-invalid')).toEqual([]);
			expect(raw.rules._tok_arm1_cp).toMatchObject({ type: 'SEQ', members: [{ type: 'STRING', value: 'w' }, {}] });
		}, 60_000);

		it('gives copy.base the renamed rule after a further rename, never the dropped mint', async () => {
			const raw = await evaluateLayers(rules, first, renamed, "edits: { tok_arm1: { '.': rename('identifier') } }", "rules: { cp: ($) => copy.base('identifier') }");
			expect((raw.layerDiagnostics ?? []).filter((d) => d.code === 'edit-entry-invalid')).toEqual([]);
			expect(raw.rules._identifier_cp).toMatchObject({ type: 'SEQ', members: [{ type: 'STRING', value: 'w' }, {}] });
		}, 60_000);

		it('copies a body whose reference meant the renamed rule, under its new name', async () => {
			const raw = await evaluateLayers(rules, first, renamed, "rules: { cp: ($) => copy.base('src') }");
			expect((raw.layerDiagnostics ?? []).filter((d) => d.code === 'edit-entry-invalid')).toEqual([]);
			expect(raw.rules._src_cp).toMatchObject({ type: 'SEQ', members: [{}, { type: 'FIELD', name: 'word', content: { type: 'SYMBOL', name: 'tok_arm1' } }, {}] });
		}, 60_000);

		it('refuses copy.base whose body reaches the name, which no longer says which rule it means', async () => {
			const raw = await evaluateLayers(rules, first, renamed, "rules: { cp: ($) => copy.base('tok') }");
			expect(raw.layerDiagnostics ?? []).toContainEqual(expect.objectContaining({ code: 'edit-entry-invalid', ownerKind: 'cp', details: expect.objectContaining({ kind: 'cp', source: 'tok' }) }));
			expect(raw.rules._tok_cp).toBeUndefined();
		}, 60_000);
	});

	it('gives copy.base in a later layer none of the edits an earlier layer made', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, "edits: { src: { '1': field('inner') } }", { bindings: "rules: { cp: ($) => copy.base('src') }" });
		expect(raw.rules._src_cp).toMatchObject({
			type: 'SEQ',
			members: [{ type: 'STRING', value: '(' }, { type: 'FIELD', name: 'word', content: { type: 'SYMBOL', name: 'word' } }, { type: 'STRING', value: ')' }]
		});
	}, 60_000);
});
