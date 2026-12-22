import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emitFactoryModules } from '../../__tests__/helpers/emit-factories.ts';
import { makeMinimalNodeMap, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { allGrammars, REPO_ROOT } from '../../grammars.ts';

interface Builders {
	readonly functions: readonly string[];
	readonly constants: readonly string[];
}

function buildersOf(module: string): Builders {
	const functions = [...new Set([...module.matchAll(/^export function (_?build\w+)/gm)].map((match) => match[1]!))].sort();
	return { functions, constants: [...module.matchAll(/^export const _?build\w+[^\n]*;$/gm)].map((match) => match[0]).sort() };
}

function bodyOf(module: string, builder: string): string {
	const start = module.search(new RegExp(`function ${builder}[<(]`));
	return module.slice(start, module.indexOf('\n}', start));
}

describe('the draft builders', () => {
	const { objects, drafts, data } = emitFactoryModules({ grammar: 'synth', ...withGeneratedIdTables((kindEntries) => makeMinimalNodeMap(kindEntries)) });

	it("stage a compound's slots from the constructor the ordinary builders call", () => {
		const builder = bodyOf(drafts, 'buildCallExpression');
		expect(builder).toMatch(/const \{ _callee[^}]* \} = D\.buildCallExpression\$data\(config\);/);
		expect(builder).toMatch(/return stageNode\(TSKindId\.CallExpression as const, \{ _callee[^}]* \}\)/);
		expect(data).toContain('function buildCallExpression$data(');
	});

	it("stage a leaf's kind and checked text, and make no leaf", () => {
		const builder = bodyOf(drafts, 'buildIdentifier');
		expect(builder).toMatch(/return stageLeaf\(TSKindId\.Identifier as const, D\.buildIdentifier\$text\(text\)\)/);
		expect(drafts).not.toMatch(/\bleafLiteral\b/);
	});

	it('read no handle, check no admission and attach no member', () => {
		expect(drafts).not.toMatch(/currentHandle|admitChildren|\.admit\?|\$with|\$engine|\$render|\[HANDLE\]/);
	});

	it('are one for each ordinary builder, with the same constants', () => {
		expect(buildersOf(drafts)).toEqual(buildersOf(objects));
	});
});

describe.each(allGrammars().map((grammar) => [grammar, join(REPO_ROOT, 'packages', grammar, 'src/factories')] as const).filter(([, factories]) => existsSync(factories)))("%s's draft builders", (_, factories) => {
	const module = (name: string): string => readFileSync(join(factories, `${name}.ts`), 'utf8');

	it('are one for each ordinary builder, with the same constants, and call no other builder module', () => {
		const drafts = module('draft');
		expect(buildersOf(drafts)).toEqual(buildersOf(module('objects')));
		expect(drafts).not.toMatch(/ from '\.\/(?:objects|records|raw|coerce)\.js'/);
	});

	it('each end in a staged construction or another draft builder', () => {
		const drafts = module('draft');
		const other = buildersOf(drafts).functions.filter((builder) => !/return (?:stageNode|stageLeaf|_?build\w+)\(/.test(bodyOf(drafts, builder)));
		expect(other).toEqual([]);
	});
});
