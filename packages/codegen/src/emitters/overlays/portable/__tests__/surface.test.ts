import { describe, expect, it } from 'vitest';
import { modelRecord } from '../../../../__tests__/helpers/node-model-record.ts';
import { type GrammarInput, readBindings, resolveRoutes, slotModelOf } from '../../../../bindings/index.ts';
import { namespaceTree } from '../namespaces.ts';
import { emitPortableSurface, fixedTextsOf, type PortableSurfaceConfig } from '../surface.ts';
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

const kindIdOf = (kind: string): string => `TSKindId.${kind[0]!.toUpperCase()}${kind.slice(1)}`;

const emit = async (scm: string, changed: Partial<PortableSurfaceConfig> = {}) => {
	const { readEntries } = resolveRoutes(await input(scm));
	return emitPortableSurface({
		nodeType: 'TestNode',
		map: 'TestMap',
		stepped: {},
		namespaces: new Set(),
		aliases: [],
		root: namespaceTree(readEntries, [], []),
		kindIdOf,
		isTested: () => false,
		textsOf: fixedTextsOf([], [], kindIdOf),
		modifierTypes: [],
		slotModifierTypes: [],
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

describe('emitPortableSurface', () => {
	it('types a path by every kind whose read holds its facts, and by one id for kinds the parser shows by one name', async () => {
		const scm = '(call) @literal.string.raw\n(assign) @literal.string.interpolated.raw';
		expect(await emit(scm)).toContain('\t"literal.string.raw": TSKindId.Assign | TSKindId.Call;');
		expect(await emit(scm, { kindIdOf: () => 'TSKindId.Call' })).toContain('\t"literal.string.raw": TSKindId.Call;');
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
			'\t"expression.call": PortableGuardAt<NodeGuardTypes, "expression.call"> & { readonly "nested": PortableIsAt["expression.call.nested"] };'
		);
		expect(text).toContain('export interface PortableIs { readonly "expression": PortableIsAt["expression"] }');
		expect(text).toContain('\t"expression.call": "expression.call" | `expression.call.${string}`;');
		expect(text).toContain('\t"expression": "expression" | `expression.${string}`;');
		expect(text).toContain("import type { TestNode } from '../types.js';");
	});

	it("gives a namespace a kinds node stamped $namespace in place of $path, and a guard like any path's", async () => {
		const text = await emit(SCM, { namespaces: new Set(['expression.assignment']) });
		expect(text).toContain('\t"expression.assignment": { readonly $namespace: "expression.assignment"; readonly "add": PortableKindsAt["expression.assignment.add"] };');
		expect(text).toContain('\t"expression.assignment.add": { readonly $path: "expression.assignment.add" };');
		expect(text).toContain(
			'\t"expression.assignment": PortableGuardAt<NodeGuardTypes, "expression.assignment"> & { readonly "add": PortableIsAt["expression.assignment.add"] };'
		);
	});

	it('names the kinds a guard has to look into, which a guard that fails keeps in the type', async () => {
		const text = await emit(SCM, { isTested: (path, kind) => path === 'expression.binary.add' && kind === 'binary' });
		expect(text).toContain('export interface PortableTested {\n\t"expression.binary.add": TSKindId.Binary;\n}');
		expect(await emit(SCM)).toContain('export interface PortableTested {\n}');
	});

	it('types a surface\'s guards as the language\'s own and by the structures they hold for', async () => {
		const text = await emit(SCM);
		expect(text).toContain('\treadonly tested: PortableTested;\n\treadonly texts: PortableTexts;\n\treadonly structures: {};\n\treadonly modifiers: TestMap[\'modifiers\'];\n\treadonly leads: PortableLeads;\n\treadonly node: TestNode;\n\treadonly kind: TSKindId;\n}');
		expect(text).toContain('export interface SurfaceGuardTypes extends NodeGuardTypes {\n\treadonly structures: PortableStructurePaths;\n}');
	});

	it('types a kind with modifiers, and each path that keeps a value of them, by its steps, and keeps the kinds beneath as they are', async () => {
		const scm = '(call) @expression.call\n(assign) @expression.call.static\n(block) @expression.call.static.private\n(binary) @expression.call.nested';
		const stepped = {
			'expression.call': {
				values: [{ segment: 'private', fact: 'access' }, { segment: 'static', fact: 'receiver' }],
				cases: [{ path: 'expression.call', held: [] }, { path: 'expression.call.static', held: [1] }, { path: 'expression.call.static.private', held: [1, 0] }],
				unbuilt: [],
				listed: ['async']
			}
		};
		const text = await emit(scm, { stepped });
		expect(text).toContain("import type { PortableGuardAt, PortableGuardSteps } from '@semmetree/types';");
		expect(text).toContain(
			['export interface PortableLeads {', '\t"expression.call": { readonly "static": "expression.call.static" };', '\t"expression.call.static": { readonly "private": "expression.call.static.private" };', '\t"expression.call.static.private": {};', '}'].join('\n')
		);
		expect(text).toContain('\t"expression.call": PortableGuardSteps<NodeGuardTypes, "expression.call"> & { readonly "nested": PortableIsAt["expression.call.nested"] };');
		expect(text).toContain('\t"expression.call.static": PortableGuardSteps<NodeGuardTypes, "expression.call.static"> & {};');
		expect(text).toContain('\t"expression.call.nested": PortableGuardAt<NodeGuardTypes, "expression.call.nested"> & {};');
	});

	it('types a path by the fixed texts of the kinds read at or under it, but not by a literal kind\'s', async () => {
		const text = await emit(SCM, { textsOf: fixedTextsOf([['call', 'go'], ['assign', '1']], ['assign'], kindIdOf) });
		expect(text).toContain('\t"expression.call": "go";');
		expect(text).toContain('\t"expression": "go";');
		expect(text).toContain('\t"expression.binary": never;');
	});

	it('types a path by the texts a claim reads as it or as a path beneath it', async () => {
		const text = await emit(SCM, { textsOf: fixedTextsOf([], [], kindIdOf, [['str', 'expression.call.nested'], ['int', 'expression.call']]) });
		expect(text).toContain('\t"expression.call.nested": "str";');
		expect(text).toContain('\t"expression.call": "int" | "str";');
		expect(text).toContain('\t"expression": "int" | "str";');
		expect(text).toContain('\t"expression.binary": never;');
	});

	it('writes types alone: no table, no modifier plan and no other value', async () => {
		expect(await emit(SCM)).not.toMatch(/export (const|function|default)/);
	});

	it('declares each kind\'s modifiers on its node interface, so a where condition\'s is takes only them', async () => {
		expect(await emit(SCM, { modifierTypes: [['Call', ['async', 'static']]] })).toContain(
			["declare module '../types.js' {", '\tinterface PortableReads extends PortableIds {}', '\tinterface Call {', '\t\treadonly __modifiers__?: "async" | "static";', '\t}', '}'].join('\n')
		);
		expect(await emit(SCM)).not.toContain('__modifiers__');
	});

	it('fills the grammar\'s portable reads in its types, so a query narrows a portable kind by the paths it reads', async () => {
		const text = await emit(SCM);
		expect(text).toContain(["declare module '../types.js' {", '\tinterface PortableReads extends PortableIds {}', '}'].join('\n'));
	});
});
