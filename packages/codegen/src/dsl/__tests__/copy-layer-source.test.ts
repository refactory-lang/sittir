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
		expect(raw.rules._tok_cp).toBeUndefined();
	}, 60_000);

	it('copies a body reaching rules enrich minted upstream when the grammar keeps them as upstream has them', async () => {
		const rules = `${RULES}, tok: () => token(choice('a', /[0-9]+/))`;
		const raw = await evaluateTempGrammar({ extras: '', rules }, '', { bindings: "rules: { cp: ($) => copy.base('tok') }" });
		expect((raw.layerDiagnostics ?? []).filter((d) => d.code === 'edit-entry-invalid')).toEqual([]);
		expect(raw.rules._tok_cp).toMatchObject({ type: 'CHOICE', members: [{ type: 'SYMBOL', name: 'tok_arm1' }, { type: 'SYMBOL', name: 'tok_arm2' }] });
		expect(raw.rules.tok_arm1).toBeDefined();
		expect(raw.rules.tok_arm2).toBeDefined();
	}, 60_000);

	it('records the upstream token as the enriched stage, not its redefinition, which stays counted', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: TOKEN_RULES }, redefined);
		expect(raw.stages?.enriched.grammar.rules.tok).toMatchObject(letters);
		expect(unverifiedRuleNames(raw)).toContain('tok');
	}, 60_000);

	it('gives copy.base in a later layer the upstream body when the first layer only declares groups', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: "src: ($) => seq('a', 'b')" }, "groups: { pair: ($) => seq('a', 'b') }", { bindings: "rules: { cp: ($) => copy.base('src') }" });
		expect(raw.rules._src_cp).toMatchObject({ type: 'SEQ', members: [{ type: 'STRING', value: 'a' }, { type: 'STRING', value: 'b' }] });
	}, 60_000);

	it('gives copy.base in a later layer the references an earlier layer renamed, under their new names', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'sittir-copy-base-rename-'));
		const dsl = (file: string) => JSON.stringify(resolve(__dirname, '..', file));
		try {
			const base = join(dir, 'base.js');
			writeFileSync(base, `module.exports = grammar({ name: 'demo', extras: () => [], rules: { source: ($) => repeat($.src), ${RULES}, word: ($) => seq('w', /[a-z]+/) } });\n`);
			writeSittirGrammarPackage(dir, base, 'demo', '', EMPTY_CONFLICT_RESOLUTIONS);
			writeFileSync(
				join(dir, 'renamed.ts'),
				`import first from './${GRAMMAR_ENTRY}';\nimport { enrich, wire } from ${dsl('index.ts')};\nimport { rename } from ${dsl('dsl-authoring.ts')};\nexport default grammar(enrich(first), wire({ edits: { word: { '.': rename('identifier') } } }));\n`
			);
			writeFileSync(
				join(dir, 'copied.ts'),
				`import renamed from './renamed.ts';\nimport { enrich, wire, copy } from ${dsl('index.ts')};\nexport default grammar(enrich(renamed), wire({ rules: { cp: ($) => copy.base('src') } }));\n`
			);
			const raw = await evaluate(join(dir, 'copied.ts'), NO_FILE_TYPES);
			expect(raw.rules._src_cp).toMatchObject({
				type: 'SEQ',
				members: [{ type: 'STRING', value: '(' }, { type: 'FIELD', name: 'word', content: { type: 'SYMBOL', name: 'identifier' } }, { type: 'STRING', value: ')' }]
			});
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}, 60_000);

	it('gives copy.base in a later layer none of the edits an earlier layer made', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, "edits: { src: { '1': field('inner') } }", { bindings: "rules: { cp: ($) => copy.base('src') }" });
		expect(raw.rules._src_cp).toMatchObject({
			type: 'SEQ',
			members: [{ type: 'STRING', value: '(' }, { type: 'FIELD', name: 'word', content: { type: 'SYMBOL', name: 'word' } }, { type: 'STRING', value: ')' }]
		});
	}, 60_000);
});
