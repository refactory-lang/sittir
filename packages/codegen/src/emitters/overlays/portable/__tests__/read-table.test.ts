import { describe, expect, it } from 'vitest';
import { modelRecord } from '../../../../__tests__/helpers/node-model-record.ts';
import { type GrammarInput, readBindings, resolveRoutes, slotModelOf } from '../../../../bindings/index.ts';
import { namespaceTree } from '../namespaces.ts';
import { portableReadTable, type PortableReadTableInput } from '../read-table.ts';
import { claimedTextsOf, guardedPathsOf, textKindsOf } from '../guarded-paths.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';

const input = async (scm: string): Promise<GrammarInput> => ({
	grammar: 'g',
	bindings: await readBindings(scm),
	model: slotModelOf(modelRecord({
		nodes: [
			{
				kind: 'binary',
				slots: [
					{ name: 'operator', accessor: 'operator', required: true, values: [{ kind: 'terminal', value: '+' }] }
				]
			},
			{ kind: 'call', slots: [] },
			{ kind: 'block', slots: [] },
			{ kind: 'assign', slots: [] }
		]
	}), {}),
	textTokens: new Set(),
	layoutSlots: [], vocabulary: EMPTY_VOCABULARY
});

const IDS = { assign: 1, binary: 2, block: 3, call: 4, plus: 5 } as const;
const idOf = (kind: string): number | undefined => (IDS as Readonly<Record<string, number>>)[kind];

const table = async (scm: string, changed: Partial<PortableReadTableInput> = {}) => {
	const routes = resolveRoutes(await input(scm));
	return portableReadTable({
		root: namespaceTree(routes.readEntries, [], []),
		namespaces: new Set(),
		aliases: [],
		routes,
		readTest: (entry) => (entry.pins.length === 0 ? [] : [{ up: 0, via: [], plan: { op: 'eq', text: '+', slots: { [IDS.binary]: 0 } } }]),
		factOf: () => undefined,
		typeOf: idOf,
		fixedText: [],
		literals: [],
		modifiers: new Map(),
		pathValues: {},
		slotModifiers: new Map(),
		...changed
	});
};

const SCM = [
	'(binary operator: "+") @expression.binary.add',
	'(binary) @expression.binary',
	'(assign) @expression.assignment.add',
	'(call) @expression.call',
	'(block (call) @expression.call.nested)'
].join('\n');

describe('portableReadTable', () => {
	it("holds each path's kind ids and the paths a structure answers it by, and each kind's entries in read order with placements nearest first", async () => {
		const { paths, entries } = await table(SCM);
		expect(paths['expression']).toEqual({ ids: [IDS.assign, IDS.binary, IDS.call], structurePaths: { under: ['expression'], also: [] } });
		expect(paths['expression.call.nested']).toEqual({ ids: [IDS.call], structurePaths: { under: ['expression.call.nested'], also: [] } });
		expect(entries[IDS.binary]).toEqual([
			{ path: 'expression.binary.add', within: [], test: [{ up: 0, via: [], plan: { op: 'eq', text: '+', slots: { [IDS.binary]: 0 } } }], refines: ['expression.binary'] },
			{ path: 'expression.binary', within: [], test: [] }
		]);
		expect(entries[IDS.call]).toEqual([
			{ path: 'expression.call.nested', within: [IDS.block], test: [], refines: ['expression.call'] },
			{ path: 'expression.call', within: [], test: [] }
		]);
	});

	it('marks a namespace, and holds one entry and one id for kinds the parser shows by one name', async () => {
		const routes = resolveRoutes({
			...(await input('(call) @literal.string.raw')),
			model: slotModelOf(modelRecord({
				nodes: [
					{ kind: 'call', slots: [] },
					{ kind: '_call', slots: [] },
					{ kind: 'holder', slots: [{ name: 'item', accessor: 'item', values: [{ kind: 'node-ref', name: '_call', parseKind: 'call' }] }] }
				]
			}), {})
		});
		const { paths, entries } = await table('(call) @literal.string.raw', { routes, root: namespaceTree(routes.readEntries, [], []), namespaces: new Set(['literal.string']), typeOf: () => IDS.call });
		expect(paths['literal.string']).toEqual({ ids: [IDS.call], structurePaths: { under: ['literal.string'], also: [] }, namespace: true });
		expect(entries).toEqual({ [IDS.call]: [{ path: 'literal.string.raw', within: [], test: [] }] });
	});

	it('states a claim its container spells once, as a fact, and never also as a read entry', async () => {
		const items = { slots: { [IDS.block]: 0 } };
		const { entries, facts } = await table('(assign) @expression.assignment.add\n(assign) @expression.assignment', {
			factOf: (entry) => (entry.vocab === 'expression.assignment.add' ? { name: 'add', path: entry.vocab, container: 'block', slot: 'statements', items, test: { op: 'eq', text: '+', ...items } } : undefined)
		});
		expect(entries[IDS.assign]).toEqual([{ path: 'expression.assignment', within: [], test: [] }]);
		expect(facts[IDS.assign]).toEqual([{ name: 'add', path: 'expression.assignment.add', container: IDS.block, slot: 'statements', items, test: { op: 'eq', text: '+', ...items } }]);
	});

	it('refuses a kind that is read and has no kind id', async () => {
		await expect(table(SCM, { typeOf: (kind) => (kind === 'call' ? undefined : idOf(kind)) })).rejects.toThrow('call is read and has no kind id');
	});
});

describe('guardedPathsOf', () => {
	const guarded = async (scm: string, path: string) => guardedPathsOf(await table(scm), []).find((held) => held.path === path);

	it('decides a path by the kind where every read of it holds the path', async () => {
		expect(await guarded('(call) @literal.string.raw\n(assign) @literal.string.interpolated.raw', 'literal.string.raw')).toMatchObject({ kinds: [IDS.assign, IDS.call], tested: [] });
		expect(await guarded('(assign) @expression.assignment.add\n(assign) @expression.assignment', 'expression.assignment.add')).toMatchObject({ kinds: [IDS.assign], tested: [] });
	});

	it('tests the node where its kind also reads without the path, naming the reads that hold and those that do not', async () => {
		expect(await guarded('(binary operator: "+") @literal.string.interpolated.raw\n(binary) @literal.string\n(assign) @literal.string.raw', 'literal.string.raw')).toMatchObject({
			kinds: [IDS.assign],
			tested: [{ kind: IDS.binary, byId: false, holds: ['literal.string.interpolated.raw'], fails: ['literal.string'] }]
		});
		expect(await guarded('(binary operator: "+") @expression.binary.add', 'expression.binary.add')).toMatchObject({ kinds: [], tested: [{ kind: IDS.binary, byId: false, holds: ['expression.binary.add'], fails: [null] }] });
	});

	it('names one test for the paths whose kinds and reads agree, and none for a path its kinds decide', async () => {
		const paths = guardedPathsOf(await table('(binary operator: "+") @literal.string.raw\n(binary) @expression.binary\n(call) @expression.call'), []);
		const testOf = (path: string) => paths.find((held) => held.path === path)!.test;
		const literals = ['literal', 'literal.string', 'literal.string.raw'].map(testOf);
		expect(new Set(literals).size).toBe(1);
		expect(testOf('expression.binary')).toMatch(/^reads\d+$/);
		expect(literals).not.toContain(testOf('expression.binary'));
		expect(testOf('expression.call')).toBeUndefined();
	});

	it('admits no kind through a read that depends on where the node sits', async () => {
		expect(await guarded('(block (call) @literal.string.interpolated.raw)\n(assign) @literal.string.raw', 'literal.string.raw')).toMatchObject({ kinds: [IDS.assign], tested: [] });
	});

	it('gives a path the texts a claim reads as it or as a path beneath it, and any other path none', async () => {
		const arm = { kind: IDS.call, builder: 'call', when: [], slots: [], presets: [], modifiers: {} };
		const claimed = claimedTextsOf({ paths: { 'expression.call.nested': { root: true, arms: [{ ...arm, text: 'str' }, arm] }, 'expression.call': { root: true, arms: [{ ...arm, text: 'int' }] } } });
		const texts = Object.fromEntries(guardedPathsOf(await table(SCM), claimed).map((held) => [held.path, held.texts]));
		expect(texts).toEqual({
			expression: ['int', 'str'],
			'expression.assignment': undefined,
			'expression.assignment.add': undefined,
			'expression.binary': undefined,
			'expression.binary.add': undefined,
			'expression.call': ['int', 'str'],
			'expression.call.nested': ['str']
		});
	});
});

describe('textKindsOf', () => {
	it('groups the kinds a text spells, leaving out the literals', async () => {
		expect(textKindsOf(await table(SCM, { fixedText: [['plus', '+'], ['assign', '+'], ['call', '1']], literals: ['call'] }))).toEqual([['+', [IDS.assign, IDS.plus]]]);
	});
});
