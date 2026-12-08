import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from './helpers/timeouts.ts';
import { allGrammars, grammarPackage } from '../grammars.ts';
import { evaluatePackage } from '../dsl/evaluate-package.ts';
import { isParserHiddenName } from '../dsl/rule-patterns.ts';
import { kindTypeName, lowerCamelCase } from '../compiler/model/casing.ts';

const copiesWithOwnShape = new Set([
	'_pointer_type_field_declaration_arm',
	'_formal_parameters_set_accessor_signature',
	'_formal_parameters_elements_set_accessor_signature'
]);

const escaped = (text: string): string => text.replace(/[$]/g, '\\$&');

function spellingsOf(copy: string, carried: boolean): RegExp {
	return new RegExp(
		[
			`(?<![A-Z])${escaped(kindTypeName(copy))}(?![a-z0-9])`,
			`(?<![A-Za-z0-9])${escaped(lowerCamelCase(copy))}(?![a-z0-9])`,
			`(?<![A-Za-z0-9_'])${escaped(copy)}(?![a-z0-9_'])`,
			...(carried ? [] : [`'${escaped(copy)}'`])
		].join('|')
	);
}

function aliasedSymbols(rule: unknown, into: Set<string>): Set<string> {
	if (Array.isArray(rule)) for (const member of rule) aliasedSymbols(member, into);
	else if (rule !== null && typeof rule === 'object') {
		const node = rule as { type?: string; content?: { type?: string; name?: string } };
		if (node.type === 'ALIAS' && node.content?.type === 'SYMBOL' && node.content.name !== undefined) into.add(node.content.name);
		for (const value of Object.values(rule)) aliasedSymbols(value, into);
	}
	return into;
}

const generatedSources = (dir: string): string[] =>
	readdirSync(dir, { recursive: true, encoding: 'utf8' })
		.filter((file) => file.endsWith('.ts'))
		.map((file) => join(dir, file));

describe('a hidden copy', () => {
	for (const grammar of allGrammars()) {
		it(`${grammar}: names nothing in the generated code`, async () => {
			const pkg = grammarPackage(grammar);
			const { splitFrom = {} } = await evaluatePackage(pkg);
			const carried = aliasedSymbols(JSON.parse(readFileSync(join(pkg.dir, '.sittir', 'src', 'grammar.json'), 'utf8')).rules, new Set());
			const copies = Object.keys(splitFrom).filter((copy) => isParserHiddenName(copy) && !copiesWithOwnShape.has(copy));
			const named = generatedSources(join(pkg.dir, 'src')).flatMap((file) => {
				const text = readFileSync(file, 'utf8');
				return copies.filter((copy) => spellingsOf(copy, carried.has(copy)).test(text)).map((copy) => `${copy} in ${file.slice(pkg.dir.length + 1)}`);
			});
			expect(named).toEqual([]);
		}, FULL_PIPELINE_TIMEOUT);
	}
});
