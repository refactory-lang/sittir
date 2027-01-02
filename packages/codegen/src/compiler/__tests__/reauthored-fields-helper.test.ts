import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';
import { contentKeysOf, droppedFieldsOf, fieldContentsOf, judgeFields, recordedRenames, type FieldEditSite } from '../../__tests__/helpers/reauthored-fields.ts';
import { copyBaseOf } from '../../dsl/automatic-variants.ts';
import { evaluate } from '../../dsl/evaluate.ts';

const fixtures = fileURLToPath(new URL('../../__tests__/fixtures/', import.meta.url));

const sym = (name: string) => ({ type: 'SYMBOL', name });
const field = (name: string, content: object, id = name) => ({ type: 'FIELD', name, content, id });
const judge = (upstream: unknown, kept: unknown) => judgeFields(fieldContentsOf(upstream), fieldContentsOf(kept));

describe('the reauthored-field guard', () => {
	it('reads a new field over the same content as a rename', () => {
		const verdict = judge(field('argument', sym('expression')), field('item', { ...sym('expression'), id: 'x' }, 'other'));
		expect(verdict).toEqual({ renamed: ['argument -> item'], dropped: [], unfielded: [], refused: [] });
	});

	it('accounts for a field whose content stays bare where an authored patch removed the label', () => {
		const upstream = field('declaration', sym('declaration'));
		const bare = new Set([JSON.stringify(sym('declaration'))]);
		const verdict = judgeFields(fieldContentsOf(upstream), fieldContentsOf(sym('declaration')), bare);
		expect(verdict).toEqual({ renamed: [], dropped: [], unfielded: ['declaration'], refused: [] });
	});

	describe('a field whose content stays bare as a named copy', () => {
		const upstream = field('declaration', sym('declaration'));
		const judgeCopy = (kept: unknown, splitFrom: Readonly<Record<string, string>>) => {
			const baseOf = copyBaseOf(splitFrom);
			return judgeFields(fieldContentsOf(upstream), fieldContentsOf(kept, new Map(), baseOf), contentKeysOf(kept, new Set(), baseOf));
		};

		it('is accounted for when the copy is made from the upstream content', () => {
			expect(judgeCopy(sym('_declaration_without_using'), { _declaration_without_using: 'declaration' })).toEqual({ renamed: [], dropped: [], unfielded: ['declaration'], refused: [] });
		});

		it('is dropped when the copy is made from other content', () => {
			expect(judgeCopy(sym('_statement_without_declaration'), { _statement_without_declaration: 'statement' }).dropped).toEqual(['declaration']);
		});
	});

	it('reports a field that is gone with nothing over its content', () => {
		expect(judge(field('argument', sym('expression')), sym('expression')).dropped).toEqual(['argument']);
	});

	it('does not pair a dropped field with an unrelated field over other content', () => {
		const verdict = judge(field('argument', sym('expression')), field('item', sym('identifier')));
		expect(verdict.dropped).toEqual(['argument']);
	});

	it('does not read a field the upstream rule already had as the replacement', () => {
		const upstream = { type: 'SEQ', members: [field('a', sym('x')), field('b', sym('x'))] };
		expect(judge(upstream, field('b', sym('x'))).dropped).toEqual(['a']);
	});

	describe('a field an edit renames at its position', () => {
		const upstream = { type: 'SEQ', members: [sym('mutable_specifier'), field('pattern', { type: 'CHOICE', members: [sym('_pattern'), sym('self')] })] };
		const judgeRenamed = (kept: unknown, sites: readonly FieldEditSite[]) =>
			judgeFields(fieldContentsOf(upstream), fieldContentsOf(kept), new Set(), recordedRenames(upstream, sites));

		it('is a rename when a cause narrows its content', () => {
			const kept = { type: 'SEQ', members: [sym('mutable_specifier'), field('name', sym('_pattern_no_top_alt'))] };
			expect(judgeRenamed(kept, [{ path: '1', form: 'field', name: 'name' }])).toEqual({ renamed: ['pattern -> name'], dropped: [], unfielded: [], refused: [] });
		});

		it('is dropped when the reauthored rule holds no field of the new name', () => {
			const kept = { type: 'SEQ', members: [sym('mutable_specifier'), sym('_pattern_no_top_alt')] };
			expect(judgeRenamed(kept, [{ path: '1', form: 'field', name: 'name' }]).dropped).toEqual(['pattern']);
		});

		it('counts only a rename recorded at the field’s own position', () => {
			const kept = { type: 'SEQ', members: [field('name', sym('mutable_specifier')), sym('_pattern_no_top_alt')] };
			expect(judgeRenamed(kept, [{ path: '0', form: 'field', name: 'name' }]).dropped).toEqual(['pattern']);
		});
	});

	describe('a field the reauthored rule declares moved', () => {
		const upstream = { type: 'SEQ', members: [field('left', sym('expression')), field('pattern', sym('record_pattern'))] };
		const judgeMoved = (kept: unknown) => {
			const moves = recordedRenames(upstream, [{ path: '1', form: 'field', name: 'right' }]);
			return judgeFields(fieldContentsOf(upstream), fieldContentsOf(kept), new Set(), moves, new Set(moves.keys()));
		};

		it('is a rename when the destination holds its content', () => {
			const right = field('right', { type: 'CHOICE', members: [sym('_type'), sym('record_pattern')] });
			expect(judgeMoved({ type: 'SEQ', members: [field('left', sym('expression')), right] })).toEqual({ renamed: ['pattern -> right'], dropped: [], unfielded: [], refused: [] });
		});

		it('is dropped when the destination holds other content', () => {
			expect(judgeMoved({ type: 'SEQ', members: [field('left', sym('expression')), field('right', sym('_type'))] }).dropped).toEqual(['pattern']);
		});
	});

	describe('a field the reauthored rule refuses by an invalid-syntax witness', () => {
		const str = (value: string) => ({ type: 'STRING', value });
		const upstream = { type: 'SEQ', members: [field('sign', { type: 'CHOICE', members: [str('-'), str('+')] }), str('readonly'), field('type', sym('type'))] };
		const judgeRefused = (forms: readonly (readonly (string | { readonly symbol: string })[])[]) =>
			judgeFields(fieldContentsOf(upstream), fieldContentsOf(field('type', sym('type'))), new Set(), new Map(), new Set(), forms);

		it('is refused when the witnesses show every leaf of its content', () => {
			expect(judgeRefused([['-', 'readonly', { symbol: 'type' }], ['+', 'readonly', { symbol: 'type' }]])).toEqual({ renamed: [], dropped: [], unfielded: [], refused: ['sign'] });
		});

		it('is dropped when the witnesses show only part of its content', () => {
			expect(judgeRefused([['-', 'readonly', { symbol: 'type' }]]).dropped).toEqual(['sign']);
		});
	});

	describe('a field whose content a semantic-gap witness of the rule shows', () => {
		const seq = (...members: readonly object[]) => ({ type: 'SEQ', members });
		const upstream = { array_type: seq(field('element', sym('_type')), field('dimensions', sym('dimensions'))), _type: sym('name'), dimensions: sym('bracket') };
		const cause = { cause: 'semantic-gap', witnesses: [{ text: 'int[][]', form: [{ symbol: '_type' }, { symbol: 'dimensions' }], kind: 'array_type', meaning: 'An array of arrays.' }] };
		const droppedWith = (body: object) =>
			droppedFieldsOf({ rules: { ...upstream, array_type: body }, ruleCauses: { array_type: { kind: 'reauthored', causes: [cause] } }, stages: { raw: { grammar: { rules: upstream } } } } as never);

		it('is no drop where the rule holds that content no longer', () => {
			expect(droppedWith(seq(field('element', sym('_type')), { type: 'STRING', value: '[]' }))).toEqual([]);
		});

		it('is dropped where the rule still holds the content, without the field', () => {
			expect(droppedWith(seq(sym('_type'), { type: 'STRING', value: '[]' }))).toEqual(['array_type.element']);
		});
	});

	it('finds a field renamed on the variants a reauthored rule mints, where the rename sits at another position than upstream\'s', async () => {
		const raw = await evaluate(resolve(fixtures, 'renamed-variant-fields-grammar.ts'), NO_FILE_TYPES);
		expect(droppedFieldsOf(raw)).toEqual([]);
	});

	it('credits no rename on a variant another rule mints, and none where an entry replaces the field\'s content', async () => {
		const raw = await evaluate(resolve(fixtures, 'unkept-renames-grammar.ts'), NO_FILE_TYPES);
		expect(droppedFieldsOf(raw)).toEqual(['host.left', 'swap.left']);
	});

	it('credits a rename on a rule the reauthored rule mints with no source edge of its own', async () => {
		const raw = await evaluate(resolve(fixtures, 'minted-rule-renames-grammar.ts'), NO_FILE_TYPES);
		expect(droppedFieldsOf(raw)).toEqual([]);
	});
});
