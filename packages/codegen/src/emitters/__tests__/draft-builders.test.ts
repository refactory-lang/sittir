import { existsSync, readdirSync, readFileSync } from 'node:fs';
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

	it('are one for each ordinary builder, with the same constants', () => {
		expect(buildersOf(module('draft'))).toEqual(buildersOf(module('objects')));
	});

	it('call no other builder module: only the table of kinds does, through the one that picks the backend in scope', () => {
		const drafts = module('draft');
		expect(drafts).not.toMatch(/ from '\.\/(?:objects|records|coerce)\.js'/);
		expect(buildersOf(drafts).functions.filter((builder) => /\bR\./.test(bodyOf(drafts, builder)))).toEqual([]);
		const [builders, table] = drafts.split('export const draftKinds: DraftKinds = {');
		expect(builders!.split('export function')[0]).not.toMatch(/\bR\./);
		expect(table).toMatch(/build: \([^)]*\) => R\.build/);
	});

	it('are named by the api alone, which imports them when an engine is made, so no module loaded up front brings them in', () => {
		const source = join(factories, '..');
		const files = readdirSync(source, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'));
		const naming = files.filter((file) => /['"](?:\.{1,2}\/)+(?:factories\/)?draft\.js['"]/.test(readFileSync(join(source, file), 'utf8')));
		expect(naming).toEqual(['api.ts']);
		expect(readFileSync(join(source, 'api.ts'), 'utf8').match(/^.*\/draft\.js.*$/gm)).toEqual(["\tdraftBuilders: () => import('./factories/draft.js'),"]);
	});

	it('each end in a staged construction or another draft builder', () => {
		const drafts = module('draft');
		const other = buildersOf(drafts).functions.filter((builder) => !/return (?:stageNode|stageLeaf|_?build\w+)\(/.test(bodyOf(drafts, builder)));
		expect(other).toEqual([]);
	});
});
