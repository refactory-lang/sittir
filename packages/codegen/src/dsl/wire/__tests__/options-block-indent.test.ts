import type { GeneratedKindEntry } from '../../symbol-table.ts';
import { describe, expect, it } from 'vitest';
import { readOptionsBlock } from '../options-block.ts';
import { preference } from '../../primitives/preference.ts';
import { indentUnitOf } from '../../../compiler/model/layout-kinds.ts';
import { indentProblemOf } from '@semmetree/model/layout-kinds';
import { indentDiagnostics } from '../../../compiler/diagnostics/grammar-diagnostics.ts';
import { BOOTSTRAP_INDENT_UNIT } from '@semmetree/model/grammars';
import { AssembledKeyword, AssembledSupertype } from '../../../compiler/model/node-map.ts';
import type { AssembledNode } from '../../../compiler/model/node-map.ts';
import { makeNodeMapWith, withGeneratedIdTables } from '../../../__tests__/helpers/node-map-fixtures.ts';
import { CHOICE, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts

const kinds = new Set(['body']);

function whitespaceMap(kindEntries: readonly GeneratedKindEntry[]) {
	const nodes = new Map<string, AssembledNode>([
		['_space', new AssembledKeyword('_space', { type: STRING, value: ' ' }, { kindEntries })],
		['_tab', new AssembledKeyword('_tab', { type: STRING, value: '\t' }, { kindEntries })],
		[
			'_layout',
			new AssembledSupertype(
				'_layout',
				{ type: CHOICE, members: [{ type: SYMBOL, name: '_space' }, { type: SYMBOL, name: '_tab' }] },
				[{ name: '_space' }, { name: '_tab' }]
			, { kindEntries })
		]
	]);
	return makeNodeMapWith(nodes);
}

describe('readOptionsBlock indent', () => {
	it('returns the declared unit and does not read it as a kind', () => {
		const read = readOptionsBlock({ indent: preference('  '), body: { before: preference('indent') } }, kinds);
		expect(read.indent).toBe('  ');
		expect(read.declarations.map((d) => d.path)).toEqual(['body/before']);
	});

	it('is undefined when the block declares none', () => {
		expect(readOptionsBlock({ body: { before: preference('indent') } }, kinds).indent).toBeUndefined();
	});

	it('takes only preference(unit)', () => {
		expect(() => readOptionsBlock({ indent: '  ' }, kinds)).toThrow("options: 'indent' takes preference(unit)");
	});
});

describe('indentUnitOf', () => {
	it('accepts a unit made of the admitted indent characters', () => {
		expect(indentUnitOf(withGeneratedIdTables((kindEntries) => whitespaceMap(kindEntries)).nodeMap, '  ', 'typescript')).toBe('  ');
		expect(indentUnitOf(withGeneratedIdTables((kindEntries) => whitespaceMap(kindEntries)).nodeMap, '\t', 'typescript')).toBe('\t');
	});

	it('throws naming the grammar when indent characters exist and none is declared', () => {
		expect(() => indentUnitOf(withGeneratedIdTables((kindEntries) => whitespaceMap(kindEntries)).nodeMap, undefined, 'typescript')).toThrow(/typescript admits indent characters .* declares no indent/);
	});

	it('rejects an empty unit and one with characters outside the admitted set', () => {
		expect(() => indentUnitOf(withGeneratedIdTables((kindEntries) => whitespaceMap(kindEntries)).nodeMap, '', 'typescript')).toThrow(/typescript indent "" is not one or more of/);
		expect(() => indentUnitOf(withGeneratedIdTables((kindEntries) => whitespaceMap(kindEntries)).nodeMap, ' x', 'typescript')).toThrow(/typescript indent " x" is not one or more of/);
	});

	it('refuses a declaration on a grammar whose whitespace admits no indent characters', () => {
		expect(() => indentUnitOf(makeNodeMapWith(new Map()), '  ', 'regex')).toThrow(/regex declares indent "  " but its whitespace admits no indent characters/);
		expect(indentUnitOf(makeNodeMapWith(new Map()), undefined, 'regex')).toBe('');
	});
});

describe('indent as a grammar diagnostic', () => {
	const nodeMap = () => withGeneratedIdTables((kindEntries) => whitespaceMap(kindEntries)).nodeMap;

	it('is blocking and names the option and the admitted characters when none is declared', () => {
		const [diagnostic] = indentDiagnostics('typescript', { nodeMap: nodeMap(), options: undefined });
		expect(diagnostic).toMatchObject({ code: 'indent-undeclared', canProceed: false, grammar: 'typescript' });
		expect(diagnostic?.proposal).toContain('indent: preference(unit)');
		expect(diagnostic?.proposal).toContain('" "');
	});

	it('names a declared unit outside the admitted characters', () => {
		const [diagnostic] = indentDiagnostics('typescript', { nodeMap: nodeMap(), options: { indent: preference(' x') } as never });
		expect(diagnostic).toMatchObject({ code: 'indent-not-admitted', canProceed: false });
	});

	it('is silent for a declared admitted unit and for a grammar that admits no indent', () => {
		expect(indentDiagnostics('typescript', { nodeMap: nodeMap(), options: { indent: preference('  ') } as never })).toEqual([]);
		expect(indentDiagnostics('regex', { nodeMap: makeNodeMapWith(new Map()), options: undefined })).toEqual([]);
	});

	it('is the check indentUnitOf throws from, and the one the bootstrap default passes', () => {
		expect(indentProblemOf([' ', '\t'], undefined, 'go')?.code).toBe('indent-undeclared');
		expect(indentProblemOf([' ', '\t'], BOOTSTRAP_INDENT_UNIT, 'go')).toBeUndefined();
	});
});
