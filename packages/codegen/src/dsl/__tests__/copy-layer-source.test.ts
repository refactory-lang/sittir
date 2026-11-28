import { describe, expect, it } from 'vitest';
import { evaluateTempGrammar } from '../../__tests__/helpers/temp-grammar.ts';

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

	it('is another copy than copy of the same source, so the two cannot share a context', async () => {
		const raw = await evaluateTempGrammar({ extras: '', rules: RULES }, '', {
			bindings: "rules: { cp: ($) => seq(copy('src'), copy.base('src')) }"
		});
		expect(raw.layerDiagnostics ?? []).toContainEqual(expect.objectContaining({ code: 'rule-name-taken', ownerKind: 'cp' }));
	}, 60_000);
});
