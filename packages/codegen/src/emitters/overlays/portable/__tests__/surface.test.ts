import { describe, expect, it } from 'vitest';
import { modelRecord } from '../../../../__tests__/helpers/node-model-record.ts';
import { type GrammarInput, readBindings, resolveRoutes, slotModelOf } from '../../../../bindings/index.ts';
import { emitPortableSurface } from '../surface.ts';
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

const emit = async (scm: string, namespaces: ReadonlySet<string> = new Set()) =>
	emitPortableSurface({
		nodeType: 'TestNode',
		claimedTexts: [],
		namespaces,
		aliases: [],
		routes: resolveRoutes(await input(scm)),
		readTest: (entry) =>
			entry.pins.length === 0
				? []
				: [{ up: 0, via: [], plan: { op: 'eq', text: '+', slots: { 1: 0 } } }],
		factOf: () => undefined,
		kindIdOf: (kind) => `TSKindId.${kind[0]!.toUpperCase()}${kind.slice(1)}`,
		fixedText: [['TSKindId.Plus', '+']],
		literals: [],
		modifiers: [],
		modifierTypes: [],
		slotModifiers: [],
		slotModifierTypes: []
	});

const SCM = [
	'(binary operator: "+") @expression.binary.add',
	'(binary) @expression.binary',
	'(assign) @expression.assignment.add',
	'(call) @expression.call',
	'(block (call) @expression.call.nested)'
].join('\n');

describe('emitPortableSurface', () => {
	it('types crossing candidates and uses the same facts for the exact-kind shortcut', async () => {
		const text = await emit('(call) @literal.string.raw\n(assign) @literal.string.interpolated.raw');
		expect(text).toContain('\t"literal.string.raw": TSKindId.Assign | TSKindId.Call;');
		expect(text).toContain('\t\t"literal.string.raw": { ids: [TSKindId.Assign, TSKindId.Call], exact: true },');
	});

	it('keeps a crossing guard conditional when the kind also reads without its fact', async () => {
		const text = await emit(
			'(binary operator: "+") @literal.string.interpolated.raw\n(binary) @literal.string\n(assign) @literal.string.raw'
		);
		expect(text).toContain('\t\t"literal.string.raw": { ids: [TSKindId.Assign, TSKindId.Binary], exact: false },');
	});

	it('ignores a fallback after an unconditional crossing claim for the exact-kind shortcut', async () => {
		const text = await emit(
			'(call) @literal.string.interpolated.raw\n(call) @literal.string\n(assign) @literal.string.raw'
		);
		expect(text).toContain('\t\t"literal.string.raw": { ids: [TSKindId.Assign, TSKindId.Call], exact: true },');
	});

	it('keeps a crossing guard conditional when its fact depends on placement', async () => {
		const text = await emit('(block (call) @literal.string.interpolated.raw)\n(assign) @literal.string.raw');
		expect(text).toContain('\t\t"literal.string.raw": { ids: [TSKindId.Assign, TSKindId.Call], exact: false },');
	});

	it('writes one entry and one id for kinds the parser shows by one name', async () => {
		const routes = resolveRoutes({
			grammar: 'g',
			bindings: await readBindings('(call) @expression.call'),
			model: slotModelOf(modelRecord({
				nodes: [
					{ kind: 'call', slots: [] },
					{ kind: '_call', slots: [] },
					{
						kind: 'holder',
						slots: [
							{ name: 'item', accessor: 'item', values: [{ kind: 'node-ref', name: '_call', parseKind: 'call' }] }
						]
					}
				]
			}), {}),
			textTokens: new Set(),
			layoutSlots: [], vocabulary: EMPTY_VOCABULARY
		});
		const text = emitPortableSurface({ nodeType: 'TestNode', claimedTexts: [], namespaces: new Set(), aliases: [], routes, readTest: () => [], factOf: () => undefined, kindIdOf: () => 'TSKindId.Call', fixedText: [], literals: [], modifiers: [], modifierTypes: [], slotModifiers: [], slotModifierTypes: [] });
		expect(text).toContain('\t"expression.call": TSKindId.Call;');
		expect(text).toContain('\t\t"expression.call": { ids: [TSKindId.Call], exact: true },');
		expect(text.match(/\[TSKindId\.Call\]: \[/g)).toHaveLength(1);
		expect(text).toContain('\t\t[TSKindId.Call]: [{ path: "expression.call", within: [], test: [] }],');
	});

	it('types each path by the kind ids read at or under it', async () => {
		const text = await emit(SCM);
		expect(text).toContain('\t"expression": TSKindId.Assign | TSKindId.Binary | TSKindId.Call;');
		expect(text).toContain('\t"expression.binary.add": TSKindId.Binary;');
	});

	it('types a kinds node and a guard per path, each holding only its child segments and taking the texts read there', async () => {
		const text = await emit(SCM);
		expect(text).toContain('\t"expression.call": never;');
		expect(text).toContain(
			'\t"expression": { readonly $path: "expression"; readonly "assignment": PortableKindsAt["expression.assignment"]; readonly "binary": PortableKindsAt["expression.binary"]; readonly "call": PortableKindsAt["expression.call"] };'
		);
		expect(text).toContain(
			'\t"expression.call": PortableGuard<PortableIds["expression.call"], TestNode, TSKindId, PortableTexts["expression.call"]> & { readonly "nested": PortableIsAt["expression.call.nested"] };'
		);
		expect(text).toContain('export interface PortableIs { readonly "expression": PortableIsAt["expression"] }');
		expect(text).toContain("import type { TestNode } from '../types.js';");
	});

	it("gives a namespace a kinds node stamped $namespace in place of $path, and a guard like any path's", async () => {
		const text = await emit(SCM, new Set(['expression.assignment']));
		expect(text).toContain('\t"expression.assignment": { readonly $namespace: "expression.assignment"; readonly "add": PortableKindsAt["expression.assignment.add"] };');
		expect(text).toContain('\t"expression.assignment.add": { readonly $path: "expression.assignment.add" };');
		expect(text).toContain(
			'\t"expression.assignment": PortableGuard<PortableIds["expression.assignment"], TestNode, TSKindId, PortableTexts["expression.assignment"]> & { readonly "add": PortableIsAt["expression.assignment.add"] };'
		);
	});

	it('types a path by the fixed texts of the kinds read at or under it', async () => {
		const routes = resolveRoutes(await input(SCM));
		const text = emitPortableSurface({
			nodeType: 'TestNode', claimedTexts: [], namespaces: new Set(), aliases: [],
			routes,
			readTest: () => [],
			factOf: () => undefined,
			kindIdOf: (kind) => `TSKindId.${kind[0]!.toUpperCase()}${kind.slice(1)}`,
			fixedText: [['TSKindId.Call', 'go']],
			literals: [],
			modifiers: [],
			modifierTypes: [],
			slotModifiers: [],
			slotModifierTypes: []
		});
		expect(text).toContain('\t"expression.call": "go";');
		expect(text).toContain('\t"expression": "go";');
		expect(text).toContain('\t"expression.binary": never;');
	});

	it('writes the table: paths, entries in read order with placements nearest first, and fixed texts', async () => {
		const text = await emit(SCM);
		expect(text).toContain('\t\t"expression.binary": { ids: [TSKindId.Binary], exact: true },');
		expect(text).toContain('\t\t"expression.binary.add": { ids: [TSKindId.Binary], exact: false },');
		expect(text).toContain('\t\t"expression.call": { ids: [TSKindId.Call], exact: true },');
		expect(text).toContain('\t\t"expression.call.nested": { ids: [TSKindId.Call], exact: false },');
		expect(text).not.toContain('aliases');
		expect(text).toContain(
			'\t\t[TSKindId.Binary]: [{ path: "expression.binary.add", within: [], test: [{"up":0,"via":[],"plan":{"op":"eq","text":"+","slots":{"1":0}}}], refines: ["expression.binary"] }, { path: "expression.binary", within: [], test: [] }],'
		);
		expect(text).toContain(
			'\t\t[TSKindId.Call]: [{ path: "expression.call.nested", within: [TSKindId.Block], test: [], refines: ["expression.call"] }, { path: "expression.call", within: [], test: [] }],'
		);
		expect(text).toContain('\tfixedText: { [TSKindId.Plus]: "+" },');
		expect(text).toContain('export const rows: PortableRows = Object.freeze({ table, querySlots, modifiers: queryModifiers });');
		expect(text).not.toContain('portableSurface');
	});

	it('decides a path by kind id when every entry a guard can reach is under it, though an entry after an unconditional one is not', async () => {
		const text = await emit(['(assign) @expression.assignment.add', '(assign) @expression.assignment'].join('\n'));
		expect(text).toContain('\t\t[TSKindId.Assign]: [{ path: "expression.assignment.add", within: [], test: [], refines: ["expression.assignment"] }, { path: "expression.assignment", within: [], test: [] }],');
		expect(text).toContain('\t\t"expression.assignment.add": { ids: [TSKindId.Assign], exact: true },');
	});

	it('states a claim its container spells once, as a fact, and never also as a read entry', async () => {
		const text = emitPortableSurface({
			nodeType: 'TestNode', claimedTexts: [], namespaces: new Set(), aliases: [],
			routes: resolveRoutes(await input(['(assign) @expression.assignment.add', '(assign) @expression.assignment'].join('\n'))),
			readTest: () => [],
			factOf: (entry) =>
				entry.vocab === 'expression.assignment.add'
					? { name: 'add', path: entry.vocab, container: 'block', slot: 'statements', items: { slots: { 1: 0 } }, test: { op: 'eq', text: '+', slots: { 1: 0 } } }
					: undefined,
			kindIdOf: (kind) => `TSKindId.${kind[0]!.toUpperCase()}${kind.slice(1)}`,
			fixedText: [],
			literals: [],
			modifiers: [],
			modifierTypes: [],
			slotModifiers: [],
			slotModifierTypes: []
		});
		expect(text).toContain('\t\t[TSKindId.Assign]: [{ path: "expression.assignment", within: [], test: [] }],');
		expect(text).toContain('\tfacts: {\n\t\t[TSKindId.Assign]: [{"container":TSKindId.Block,"name":"add","path":"expression.assignment.add"');
	});

	it('declares each kind\'s modifiers on its node interface, so a where condition\'s is takes only them', async () => {
		const text = emitPortableSurface({
			nodeType: 'TestNode', claimedTexts: [], namespaces: new Set(), aliases: [],
			routes: resolveRoutes(await input(SCM)),
			readTest: () => [],
			factOf: () => undefined,
			kindIdOf: (kind) => `TSKindId.${kind[0]!.toUpperCase()}${kind.slice(1)}`,
			fixedText: [],
			literals: [],
			modifiers: [],
			modifierTypes: [['Call', ['async', 'static']]],
			slotModifiers: [],
			slotModifierTypes: []
		});
		expect(text).toContain(["declare module '../types.js' {", '\tinterface PortableReads extends PortableIds {}', '\tinterface Call {', '\t\treadonly __modifiers__?: "async" | "static";', '\t}', '}'].join('\n'));
		const none = emitPortableSurface({ nodeType: 'TestNode', claimedTexts: [], namespaces: new Set(), aliases: [], routes: resolveRoutes(await input(SCM)), readTest: () => [], factOf: () => undefined, kindIdOf: (kind) => `TSKindId.${kind[0]!.toUpperCase()}${kind.slice(1)}`, fixedText: [], literals: [], modifiers: [], modifierTypes: [], slotModifiers: [], slotModifierTypes: [] });
		expect(none).not.toContain('__modifiers__');
	});

	it('fills the grammar\'s portable reads in its types, so a query narrows a portable kind by the paths it reads', async () => {
		const text = await emit(SCM);
		expect(text).toContain(["declare module '../types.js' {", '\tinterface PortableReads extends PortableIds {}', '}'].join('\n'));
	});
});
