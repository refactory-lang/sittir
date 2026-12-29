import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emitFactoryModules } from '../../__tests__/helpers/emit-factories.ts';
import { makeMinimalNodeMap, withGeneratedIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { allGrammars, REPO_ROOT } from '../../grammars.ts';
import { DraftKindTable, type DraftFacts, type DraftHop } from '../draft-kinds.ts';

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

	it('read no handle but to count their arguments, check no admission and attach no member', () => {
		expect(drafts).not.toMatch(/currentHandle\(\)(?!\?\.admitArguments\?\.\()|admitChildren|\.admit\?|\$with|\$engine|\$render|\[HANDLE\]/);
	});

	it('are one for each ordinary builder, with the same constants', () => {
		expect(buildersOf(drafts)).toEqual(buildersOf(objects));
	});
});

const NO_FACTS: DraftFacts = { many: [], units: [], texts: [], counts: [], crosses: [], branch: undefined, settings: [], wrappers: [], keys: [], lists: [], listed: [], items: undefined, lone: undefined, check: undefined };

describe('the questions a draft asks about a kind', () => {
	const written = (fill: (table: DraftKindTable) => void): string => {
		const table = new DraftKindTable();
		fill(table);
		return table.lines([]).join('\n');
	};
	const call = (kind: string) => ({ kind, build: `R.build(slots)` });

	it('are answered by a switch on the kind, where kinds with one answer share a case', () => {
		const text = written((table) => {
			table.add({ ...call('K.A'), facts: { ...NO_FACTS, many: ['items', 'more'] } });
			table.add({ ...call('K.B'), facts: NO_FACTS });
			table.add({ ...call('K.C as const'), facts: { ...NO_FACTS, many: ['items', 'more'] } });
		});
		expect(bodyOf(text, 'isRepeated')).toBe(['function isRepeated(kind: number, slot: string): boolean {', '  switch (kind) {', '    case K.A:', '    case K.C:', '      return slot === "items" || slot === "more";', '  }', '  return false;'].join('\n'));
	});

	it('are answered alike for every kind where no kind has the fact, and name what they do not read with an underscore', () => {
		const text = written((table) => table.add({ ...call('K.A'), facts: NO_FACTS }));
		expect(bodyOf(text, 'clearCrossed')).toBe('function clearCrossed(_kind: number, _slot: string, _clear: (slot: string) => void): void {');
		expect(bodyOf(text, 'fromSlots')).toContain('fromSlots(kind: number, slots: Readonly<Record<string, unknown>>, _options: object): unknown {');
		expect(bodyOf(text, 'contentSlot')).toBe('function contentSlot(_kind: number): string | undefined {\n  return undefined;');
	});

	it('refuse two builders of one kind, and a wrapper that holds its content in two slots', () => {
		expect(() => written((table) => { table.add({ ...call('K.A'), facts: NO_FACTS }); table.add({ ...call('K.A as const'), facts: NO_FACTS }); })).toThrow('two builders stage K.A');
		expect(() => written((table) => { table.addChain('a.x', [{ wrapper: 'K.W', content: 'one' }]); table.addChain('b.y', [{ wrapper: 'K.W', content: 'two' }]); })).toThrow("K.W wraps what it holds in 'one' and in 'two'");
	});

	it('refuse wrappers a walk from one to the next would not go through', () => {
		const through = (inner: DraftFacts['wrappers'], hops: readonly DraftHop[]) => () => written((table) => { table.add({ ...call('K.W'), facts: { ...NO_FACTS, wrappers: inner } }); table.addChain('a.x', hops); });
		const [outer, inner] = [{ wrapper: 'K.W', content: 'held' }, { wrapper: 'K.V', content: 'held' }];
		expect(through([['held', 'K.V']], [outer, inner])).not.toThrow();
		expect(through([], [outer])).not.toThrow();
		expect(through([['held', 'K.V']], [outer])).toThrow("a.x goes through K.W, but 'held' of K.W goes on to K.V");
		expect(through([], [outer, inner])).toThrow("a.x goes through K.W, K.V, but 'held' of K.W goes on to its content");
	});
});

describe.each(allGrammars().map((grammar) => [grammar, join(REPO_ROOT, 'packages', grammar, 'src/factories')] as const).filter(([, factories]) => existsSync(factories)))("%s's draft builders", (_, factories) => {
	const module = (name: string): string => readFileSync(join(factories, `${name}.ts`), 'utf8');

	it('are one for each ordinary builder, with the same constants', () => {
		expect(buildersOf(module('draft'))).toEqual(buildersOf(module('objects')));
	});

	it('call no other builder module: only the function that builds from stored slots does, through the one that picks the backend in scope', () => {
		const drafts = module('draft');
		expect(drafts).not.toMatch(/ from '\.\/(?:objects|records|coerce)\.js'/);
		expect(buildersOf(drafts).functions.filter((builder) => /\bR\./.test(bodyOf(drafts, builder)))).toEqual([]);
		expect(drafts.split('export function')[0]).not.toMatch(/\bR\./);
		const [first, ...more] = [...drafts.matchAll(/^export function (\w+)/gm)].map((match) => match[1]!).filter((name) => /\bR\./.test(bodyOf(drafts, name)));
		expect([first, more]).toEqual(['fromSlots', []]);
	});

	it('hold no table: a constant is a kind id or another builder', () => {
		const constants = [...module('draft').matchAll(/^(?:export )?const (\w+)(?::[^=]*)? = ([^\n]*)$/gm)].filter(([, , value]) => !/^(?:TSKindId\.\w+(?: as const)?|_?build\w+(?:\.\w+)*);$/.test(value!));
		expect(constants.map(([line]) => line)).toEqual([]);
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
