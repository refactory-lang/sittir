import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { evaluate } from '../../dsl/evaluate.ts';
import { linkPredicted } from '../../__tests__/helpers/linked.ts';
import { normalizeGrammar } from '../normalize.ts';
import { assemble, AssembleCtx, FactoryInlineUnnestableError } from '../assemble.ts';
import { assertCompilation, diagnoseGrammar } from '../compile.ts';
import { rawIdTablesOf } from '../../__tests__/helpers/linked.ts';
import { DiagnosticSink } from '../../types/diagnostics.ts';
import { wire } from '../../dsl/wire/wire.ts';
import type { AssembledNodeMap } from '../assemble.ts';
import { emptyBase } from '../../__tests__/helpers/empty-base.ts';
import { grammarPackage } from '../../grammars.ts';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';

// evaluate() reads a module from disk, so an inline grammar has to become a
// real file. The chain below mirrors generate()'s own phase order.
async function compileGrammarSource(source: string): Promise<AssembledNodeMap> {
	const dir = mkdtempSync(resolve(tmpdir(), 'semmetree-factory-inline-'));
	const entry = resolve(dir, 'grammar.js');
	writeFileSync(entry, source, 'utf8');
	try {
		const diagnostics = new DiagnosticSink();
		const raw = await evaluate(entry, NO_FILE_TYPES);
		const linked = linkPredicted(raw, { diagnostics });
		const normalized = normalizeGrammar(linked);
		const nodeMap = assemble(AssembleCtx.from(normalized, diagnostics));
		assertCompilation({
			grammar: 'fi',
			package: grammarPackage('fi'),
			evaluated: raw,
			raw,
			linked,
			normalized,
			nodeMap,
			generatedIdTables: linked.generatedIdTables,
			diagnostics,
			slotGroupingDiagnostics: [],
			grammarDiagnostics: [],
			surfacedCompilerAt: 0,
			diagnosticRecords: []
		});
		return nodeMap;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

async function diagnoseGrammarSource(source: string) {
	const dir = mkdtempSync(resolve(tmpdir(), 'semmetree-factory-inline-'));
	const entry = resolve(dir, 'grammar.js');
	writeFileSync(entry, source, 'utf8');
	try {
		const raw = await evaluate(entry, NO_FILE_TYPES);
		return diagnoseGrammar({ grammar: 'fi', evaluated: raw, generatedIdTables: rawIdTablesOf(raw) });
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

const nestableGrammar = (factoryInline: string): string =>
	`module.exports = grammar({
  name: "fi",
  rules: {
    root: ($) => seq($.visibility, "x"),
    visibility: ($) => seq("pub", optional($.in_path)),
    in_path: ($) => seq("(", "in", $.path, ")"),
    path: ($) => /[a-z]+/
  }${factoryInline}
});\n`;

describe('factoryInline', () => {
	it('threads the wire config section onto the wired opts', () => {
		const factoryInline = ($: Record<string, unknown>): unknown[] => [$.in_path];
		const wired = wire({ name: 'fi', rules: { root: () => 'x' }, factoryInline }, emptyBase);
		expect(wired.factoryInline).toBe(factoryInline);
	});

	it('collects the declared names onto the raw grammar', async () => {
		const dir = mkdtempSync(resolve(tmpdir(), 'semmetree-factory-inline-raw-'));
		const entry = resolve(dir, 'grammar.js');
		writeFileSync(entry, nestableGrammar(',\n  factoryInline: ($) => [$.in_path]'), 'utf8');
		try {
			const raw = await evaluate(entry, NO_FILE_TYPES);
			expect(raw.factoryInline).toEqual(['in_path']);
			expect(linkPredicted(raw).factoryInline).toEqual(new Set(['in_path']));
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('stamps the attribute on the listed kind and nothing else', async () => {
		const nodeMap = await compileGrammarSource(nestableGrammar(',\n  factoryInline: ($) => [$.in_path]'));
		expect(nodeMap.nodes.get('in_path')?.factoryInline).toBe(true);
		expect(nodeMap.nodes.get('visibility')?.factoryInline).toBe(false);
		expect(nodeMap.nodes.get('root')?.factoryInline).toBe(false);
	});

	it('leaves every node unstamped when the section is absent', async () => {
		const nodeMap = await compileGrammarSource(nestableGrammar(''));
		for (const node of nodeMap.nodes.values()) expect(node.factoryInline).toBe(false);
	});

	it('rejects an inline kind that is the grammar root', async () => {
		await expect(compileGrammarSource(nestableGrammar(',\n  factoryInline: ($) => [$.root]'))).rejects.toThrow(FactoryInlineUnnestableError);
	});

	it('reports an unnestable inline kind as a named record at the gate', async () => {
		const diagnosis = await diagnoseGrammarSource(nestableGrammar(',\n  factoryInline: ($) => [$.root]'));
		expect(diagnosis.passed).toBe(false);
		expect(diagnosis.blocked).toMatchObject([{ code: 'factory-inline-unnestable', ownerKind: 'root', canProceed: false }]);
	});

	it('rejects an inline kind referenced by no slot', async () => {
		await expect(
			compileGrammarSource(
				`module.exports = grammar({
  name: "fi",
  rules: {
    root: ($) => seq($.visibility, "x"),
    visibility: ($) => "pub",
    orphan: ($) => "y"
  },
  factoryInline: ($) => [$.orphan]
});\n`
			)
		).rejects.toThrow(FactoryInlineUnnestableError);
	});

	it('rejects an inline kind reachable through a supertype OF a supertype outside its own parents', async () => {
		await expect(
			compileGrammarSource(
				`module.exports = grammar({
  name: "fi",
  supertypes: ($) => [$.outer, $.inner],
  rules: {
    root: ($) => seq($.holder, $.outer),
    holder: ($) => seq("(", $.in_path, ")"),
    outer: ($) => choice($.inner, $.path),
    inner: ($) => choice($.in_path, $.other),
    in_path: ($) => seq("in", $.path),
    other: ($) => "o",
    path: ($) => /[a-z]+/
  },
  factoryInline: ($) => [$.in_path]
});\n`
			)
		).rejects.toThrow(FactoryInlineUnnestableError);
	});

	it('accepts an inline kind whose nested supertypes are referenced only by its own parents', async () => {
		const nodeMap = await compileGrammarSource(
			`module.exports = grammar({
  name: "fi",
  supertypes: ($) => [$.outer, $.inner],
  rules: {
    root: ($) => seq($.holder, "x"),
    holder: ($) => seq("(", $.in_path, ")", $.outer),
    outer: ($) => choice($.inner, $.path),
    inner: ($) => choice($.in_path, $.other),
    in_path: ($) => seq("in", $.path),
    other: ($) => "o",
    path: ($) => /[a-z]+/
  },
  factoryInline: ($) => [$.in_path]
});\n`
		);
		expect(nodeMap.nodes.get('in_path')?.factoryInline).toBe(true);
	});

	it('rejects an inline kind reachable through a supertype outside its own parents', async () => {
		await expect(
			compileGrammarSource(
				`module.exports = grammar({
  name: "fi",
  supertypes: ($) => [$._item],
  rules: {
    root: ($) => seq($.holder, $._item),
    holder: ($) => seq("(", $.in_path, ")"),
    _item: ($) => choice($.in_path, $.path),
    in_path: ($) => seq("in", $.path),
    path: ($) => /[a-z]+/
  },
  factoryInline: ($) => [$.in_path]
});\n`
			)
		).rejects.toThrow(FactoryInlineUnnestableError);
	});
});
