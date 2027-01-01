import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BINDINGS_MODULE } from '@semmetree/model/grammars';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateSemmetreeGrammar, writeSemmetreeGrammarPackage } from '../../__tests__/helpers/semmetree-grammar.ts';
import type { RawGrammar } from '../../compiler/types.ts';
import { fieldRenameIssue, fieldWrapIssue, type FieldRename, type FieldWrap } from '../../dsl/bind.ts';
import { evaluate } from '../../dsl/evaluate.ts';
import { boundFieldNameOf } from '../../dsl/verbs/effects.ts';
import { layerPath } from '../../grammars.ts';
import { compileWordMatcher } from '../../util/word-matcher.ts';
import { type ClaimFact, deriveGrammarBindings, type GrammarBindingsInput, printBindingsModule, type SlotFact } from '../index.ts';
import { grammarBindingsPatches } from '../grammar-bindings.ts';

const TAKEN = 'slot name is already a field of the owner';
const SYM = (name: string) => ({ type: 'SYMBOL', name });
const FIELD = (name: string, content: unknown) => ({ type: 'FIELD', name, content });
const AS = { type: 'STRING', value: 'as' };
const pairOf = (...members: unknown[]) => ({ name: 'demo', rules: { pair: { type: 'SEQ', members }, word: { type: 'PATTERN', value: '[a-z]+' }, digits: { type: 'PATTERN', value: '[0-9]+' } } });
const PAIR = pairOf(FIELD('name', SYM('word')), AS, FIELD('alias', SYM('word')));
const HALF = pairOf(SYM('digits'), AS, FIELD('name', SYM('word')));

const rename = (from: string, to: string): FieldRename => ({ owner: 'pair', from, to });
const wrap = (field: string): FieldWrap => ({ owner: 'pair', field, target: { symbol: 'digits' } });
const [away, into, back] = [rename('name', 'export'), rename('alias', 'name'), rename('name', 'alias')];

describe('a field name the same batch renames away', () => {
	it.each([
		['the rename away first', [away, into]],
		['the rename away last', [into, away]],
		['a swap', [back, into]]
	])('is free for another field: %s', (_, batch) => {
		expect(batch.map((edit) => fieldRenameIssue(PAIR, edit, batch))).toEqual([undefined, undefined]);
	});

	it('is free for a wrap', () => {
		expect(fieldWrapIssue(HALF, wrap('name'), [wrap('name'), away])).toBeUndefined();
	});

	it('stays taken where no rename moves it, and where only another owner renames its own', () => {
		expect(fieldRenameIssue(PAIR, into, [into])).toBe(TAKEN);
		expect(fieldRenameIssue(PAIR, into, [into, { ...away, owner: 'word' }])).toBe(TAKEN);
		expect(fieldWrapIssue(HALF, wrap('name'), [wrap('name')])).toBe(TAKEN);
	});
});

describe('the edits of two fields renamed together', () => {
	const editsOf = (grammar: object, renames: readonly FieldRename[], wraps: readonly FieldWrap[] = []) =>
		Object.fromEntries((grammarBindingsPatches(grammar as never, renames, wraps).get('pair') ?? []).flat().map(({ path, edit }) => [path, edit.field]));

	it.each([
		['the rename away first', [away, into], { 0: 'export', 2: 'name' }],
		['the rename away last', [into, away], { 0: 'export', 2: 'name' }],
		['a swap', [back, into], { 0: 'alias', 2: 'name' }],
		['a swap, the other way round', [into, back], { 0: 'alias', 2: 'name' }]
	])('name each field by its own rename: %s', (_, renames, expected) => {
		expect(editsOf(PAIR, renames)).toEqual(expected);
	});

	it('name a wrap beside the field that leaves its name', () => {
		expect(editsOf(HALF, [away], [wrap('name')])).toEqual({ 0: 'name', 2: 'export' });
	});
});

describe('the bindings of a rule whose two fields are renamed together', () => {
	let dir: string;
	let baseModule: string;
	let base: RawGrammar;

	beforeAll(async () => {
		dir = mkdtempSync(join(tmpdir(), 'bindings-together-'));
		baseModule = join(dir, 'base.mjs');
		writeFileSync(
			baseModule,
			`export default grammar({
	name: 'bindtest',
	rules: {
		source_file: $ => repeat(choice($.renamed, $.turned, $.numbered, $.crowded)),
		renamed: $ => seq('r', field('name', $.identifier), 'as', field('alias', $.identifier)),
		turned: $ => seq('t', field('alias', $.identifier), 'as', field('name', $.identifier)),
		numbered: $ => seq('n', $.digits, 'as', field('name', $.identifier)),
		crowded: $ => seq('c', field('name', $.identifier), 'as', field('alias', $.identifier), 'to', field('export', $.identifier)),
		identifier: _ => /[a-z]+/,
		digits: _ => /[0-9]+/
	}
});
`
		);
		base = await evaluateSemmetreeGrammar(baseModule, 'bindtest');
	}, 120_000);
	afterAll(() => rmSync(dir, { recursive: true, force: true }));

	const PATH = 'declaration.import';
	const claim = (kind: string): ClaimFact => ({ vocab: PATH, kind, field: null, predicates: [], toplevel: true, within: [], fieldLiterals: {}, absent: [], tokens: [], children: [], line: 1 });
	const slotAt = (owner: string, name: string, at: Partial<SlotFact>): SlotFact => ({ route: 'rename', owner, name, field: null, kind: null, after: null, anchor: null, ...at }) as SlotFact;
	const swapped = (owner: string): SlotFact[] => [slotAt(owner, 'export', { field: 'name' }), slotAt(owner, 'name', { field: 'alias' })];

	const derive = (owner: string, slots: readonly SlotFact[], declared: readonly string[]) =>
		deriveGrammarBindings({
			file: 'packages/bindtest/bindings.scm',
			facts: { claims: [claim(owner)], slots, containers: [], templates: [], unclaimed: [] },
			base,
			layerRules: base.rules,
			wordMatcher: compileWordMatcher(base.word, base.rules),
			naming: { shortened: new Set<string>(), subNamespaces: new Set<string>() },
			vocabSlots: new Map([[PATH, new Set(declared)]]),
			routes: { slots: new Map(), vocabOf: new Map([[owner, PATH]]), claims: [] },
			model: new Map()
		} as unknown as GrammarBindingsInput);

	it.each([['renamed'], ['turned']])('names each field of %s once in the layer it prints, whichever comes first in the rule', async (owner) => {
		const { bindings, report } = derive(owner, swapped(owner), ['export', 'name']);
		expect(report.residue).toEqual([]);
		const pkg = mkdtempSync(join(dir, 'pkg-'));
		writeSemmetreeGrammarPackage(pkg, baseModule, 'bindtest');
		writeFileSync(
			join(pkg, BINDINGS_MODULE),
			(await printBindingsModule('probe', { ...bindings, renames: {} }, 'h'))
				.replace("'../codegen/src/dsl/dsl-authoring.ts'", JSON.stringify(join(__dirname, '../../dsl/dsl-authoring.ts')))
				.replace(/^\/\/\/ <reference.*\n/m, '')
		);
		const raw = await evaluate(layerPath({ dir: pkg }, 'top'), NO_FILE_TYPES);
		const { members } = raw.rules[owner] as unknown as { readonly members: readonly { readonly type: string; readonly name?: string }[] };
		const names = members.flatMap((member) => (member.type === 'FIELD' ? [member.name] : []));
		expect(names).toEqual(owner === 'renamed' ? ['export', 'name'] : ['name', 'export']);
		const nameOf = boundFieldNameOf((raw.bindingEffects ?? []).filter((effect) => effect.kind === 'segment'), { rules: raw.rules });
		expect([nameOf(owner, 'name'), nameOf(owner, 'alias')]).toEqual(['export', 'name']);
	}, 60_000);

	it('names a wrapped child by the name a rename frees', () => {
		const { bindings, report } = derive('numbered', [slotAt('numbered', 'name', { kind: 'digits' }), slotAt('numbered', 'export', { field: 'name' })], ['export', 'name']);
		expect(report.residue).toEqual([]);
		expect(bindings.patches.get('numbered')!.flat()).toEqual([
			{ path: '1', edit: { field: 'name' } },
			{ path: '3', edit: { field: 'export' } }
		]);
	});

	it('refuses the second rename when the one that frees its name is refused', () => {
		const { bindings, report } = derive('crowded', swapped('crowded'), ['export', 'name']);
		expect(bindings.patches).toEqual(new Map());
		expect(report.residue).toEqual([
			{ cause: TAKEN, row: 'crowded.export' },
			{ cause: TAKEN, row: 'crowded.name' }
		]);
	});
});
