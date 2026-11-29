import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, it, expect } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';
import { evaluatePackage } from '../../dsl/evaluate-package.ts';
import { precedenceEntryName } from '../../dsl/rule-patterns.ts';
import { allGrammars, grammarPackage } from '../../grammars.ts';
import { canonicalGrammar } from '../canonical-rules.ts';
import type { EvaluatedGrammar } from '../types.ts';

interface CompiledGrammarJson {
	readonly rules: Record<string, unknown>;
	readonly externals?: readonly { readonly name?: string }[];
	readonly inline?: readonly string[];
	readonly conflicts?: readonly (readonly string[])[];
	readonly reserved?: Readonly<Record<string, readonly unknown[]>>;
	readonly precedences?: readonly (readonly unknown[])[];
}

function compiledGrammarJson(grammar: string): CompiledGrammarJson {
	const path = join(import.meta.dirname, '../../../../', grammar, '.sittir/src/grammar.json');
	return JSON.parse(readFileSync(path, 'utf8')) as CompiledGrammarJson;
}

function compiledNames(compiled: CompiledGrammarJson): ReadonlySet<string> {
	const externals = (compiled.externals ?? []).flatMap((external) => (external.name === undefined ? [] : [external.name]));
	return new Set([...Object.keys(compiled.rules), ...externals]);
}

describe.each(['rust', 'typescript', 'python'])('%s metadata lists match what tree-sitter compiled', (grammar) => {
	let raw: Awaited<ReturnType<typeof evaluatePackage>>;

	beforeAll(async () => {
		raw = await evaluatePackage(grammarPackage(grammar));
	}, FULL_PIPELINE_TIMEOUT);

	it('inline equals grammar.json inline', () => {
		const compiled = compiledGrammarJson(grammar);
		const live = compiledNames(compiled);
		expect(raw.inline.filter((name) => live.has(name))).toEqual(compiled.inline ?? []);
	});

	it('conflicts equal grammar.json conflicts', () => {
		const compiled = compiledGrammarJson(grammar);
		const live = compiledNames(compiled);
		expect(raw.conflicts.filter((group) => group.every((name) => live.has(name)))).toEqual(compiled.conflicts ?? []);
	});

	it('reserved wordsets equal grammar.json reserved', () => {
		expect(raw.reserved).toEqual(compiledGrammarJson(grammar).reserved);
	});
});


const rulesBeyond = (rules: Readonly<Record<string, unknown>>, other: Readonly<Record<string, unknown>>): string[] => Object.keys(rules).filter((name) => !Object.hasOwn(other, name));

describe('rulesBeyond', () => {
	it('lists a rule named like an Object.prototype property', () => {
		expect(rulesBeyond({ constructor: {}, toString: {}, kept: {} }, { kept: {} })).toEqual(['constructor', 'toString']);
	});
});

const withoutInlineFlags = (rule: unknown): unknown => {
	if (Array.isArray(rule)) return rule.map(withoutInlineFlags);
	if (rule === null || typeof rule !== 'object') return rule;
	const node = rule as Record<string, unknown>;
	return Object.fromEntries(Object.entries(node).flatMap(([key, value]) => (key === 'inline' && node.type === 'SYMBOL' ? [] : [[key, withoutInlineFlags(value)]])));
};

describe.each(allGrammars())('%s evaluated IR equals the IR of the grammar tree-sitter compiled', (grammar) => {
	let raw: Awaited<ReturnType<typeof evaluatePackage>>;
	let compiled: CompiledGrammarJson;
	let read: ReturnType<typeof canonicalGrammar>;

	beforeAll(async () => {
		raw = await evaluatePackage(grammarPackage(grammar));
		compiled = compiledGrammarJson(grammar);
		read = canonicalGrammar({ ...compiled, evaluateSynthesized: new Set() } as unknown as EvaluatedGrammar, raw.fileTypes);
	}, FULL_PIPELINE_TIMEOUT);

	it('holds every rule of grammar.json, and beyond them only the external tokens, which grammar.json lists without rules', () => {
		const externals = new Set((compiled.externals ?? []).flatMap((external) => (external.name === undefined ? [] : [external.name])));
		expect(rulesBeyond(raw.rules, read.rules).filter((name) => !externals.has(name))).toEqual([]);
		expect(rulesBeyond(read.rules, raw.rules)).toEqual([]);
	});

	it("equals grammar.json's rules, but for each reference's inline flag, a splice decision grammar.json does not carry", () => {
		const evaluated = Object.fromEntries(Object.keys(read.rules).map((name) => [name, withoutInlineFlags(raw.rules[name])]));
		expect(evaluated).toEqual(withoutInlineFlags(read.rules));
	});

	it("equals grammar.json's extras, externals, supertypes and word, where grammar.json omits an absent word", () => {
		for (const list of ['extras', 'externals', 'supertypes'] as const) expect(raw[list]).toEqual(read[list]);
		expect(raw.word).toEqual(read.word ?? null);
	});

	it("names grammar.json's precedences entry for entry", () => {
		expect(raw.precedences).toEqual((compiled.precedences ?? []).map((group) => group.flatMap((entry) => precedenceEntryName(entry) ?? [])));
	});
});
