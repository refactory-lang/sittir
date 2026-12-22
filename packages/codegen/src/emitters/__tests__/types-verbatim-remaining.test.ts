import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import type { TypeExpression } from '../inputs/type-expression.ts';
import type { NamespaceMember, TypesItem } from '../inputs/types.ts';
import { emitTypesModules } from '../types.ts';
import { arrayType, functionType, genericType, objectType, predefinedType, typeIdentifier, unionType, verbatimType } from '../type-expression.ts';

const SETTER_AND_LIST_TEXT_SITES = ['__slotHints__/SlotHint#0', '__slotHints__/Exclude#0', '__slotHints__/ListViewHint#0', '__inputHints__/NonEmptyArray#0', 'accessor/blank-arm'];

const SURFACE_MAIN_TYPE_SITES = [
	'$type/member',
	'$snapshot/Snapshot#0',
	'extends Bound/BoundOf#0',
	'extends BoundSurface/BoundOf#0',
	'extends Parsed/ParsedOf#0',
	'extends ParsedSurface/ParsedOf#0',
	'namespace Bound/FlatShapesOf#1',
	'namespace Parsed/FlatShapesOf#1',
	'namespace Bound/BranchShapesOf#1',
	'namespace Parsed/BranchShapesOf#1'
];

const SURFACE_MEMBER_TEXT_SITES = ['member text of Bound', 'member text of Parsed'];

const SURFACE_ARGUMENT_ROW_SITES = ['namespace BuildArgs/alias', 'namespace LooseArgs/alias'];

const SPELLING_MEMBER_SITES = ['namespace Options/alias'];

const FACTORY_TEXT_SITES = new Set<string>([...SETTER_AND_LIST_TEXT_SITES, ...SURFACE_MAIN_TYPE_SITES, ...SURFACE_MEMBER_TEXT_SITES, ...SURFACE_ARGUMENT_ROW_SITES, ...SPELLING_MEMBER_SITES]);

const isBlankArmRead = (type: TypeExpression): boolean =>
	type.kind === 'unionType' && type.members.length === 2 && type.members[0]!.kind === 'verbatimType' && type.members[1]!.kind === 'predefinedType' && type.members[1]!.name === 'undefined';

function locations(type: TypeExpression, top: string, context: string): string[] {
	switch (type.kind) {
		case 'verbatimType':
			return [`${top}/${context}`];
		case 'genericType':
			return type.typeArguments.flatMap((argument, index) => locations(argument, top, `${type.name}#${index}`));
		case 'unionType':
		case 'intersectionType':
			return type.members.flatMap((member) => locations(member, top, context));
		case 'objectType':
			return type.members.flatMap((member) => locations(member.type, top, context));
		case 'tupleType':
			return type.elements.flatMap((element) => locations(element, top, context));
		case 'arrayType':
			return locations(type.element, top, context);
		case 'restType':
		case 'readonlyType':
		case 'parenthesizedType':
			return locations(type.type, top, context);
		case 'lookupType':
			return [type.type, type.indexType].flatMap((part) => locations(part, top, context));
		case 'functionType':
			return isBlankArmRead(type.returnType) ? [`${top}/blank-arm`] : locations(type.returnType, top, 'function');
		default:
			return [];
	}
}

const topOf = (name: string): string => (name.startsWith('__') || name.startsWith('$') ? name : 'accessor');

function verbatimSites(items: readonly (TypesItem | NamespaceMember)[], inNamespace = false): string[] {
	return items.flatMap((item) => {
		if (item.kind === 'interface')
			return [
				...item.members.flatMap((member) => locations(member.type, typeof member.name === 'string' ? topOf(member.name) : 'accessor', 'member')),
				...(item.extends ?? []).flatMap((type) => locations(type, `extends ${item.name}`, 'alias')),
				...((item.verbatimMembers ?? []).length > 0 ? [`member text of ${item.name}`] : [])
			];
		if (item.kind === 'typeAlias') return locations(item.type, inNamespace ? `namespace ${item.name}` : `alias ${item.name}`, 'alias');
		if (item.kind === 'namespace') return verbatimSites(item.members, true);
		return [];
	});
}

describe('the types module input', async () => {
	const grammars = ['rust', 'typescript'];
	const emitted = await Promise.all(
		grammars.map(async (grammar) => {
			const { nodeMap, generatedIdTables } = await emitReadyModel(grammar);
			const modules = emitTypesModules({ grammar, nodeMap, generatedIdTables });
			return { grammar, modules: [modules.types, modules.internal] };
		})
	);

	it('carries a verbatim type only where the factory emitters write the type text', () => {
		const all = new Set<string>();
		for (const { modules } of emitted) {
			for (const { items } of modules) {
				const found = new Set(verbatimSites(items));
				expect([...found].filter((site) => !FACTORY_TEXT_SITES.has(site)).sort()).toEqual([]);
				for (const site of found) all.add(site);
			}
		}
		expect([...all].sort()).toEqual([...FACTORY_TEXT_SITES].sort());
	});

	it('carries every interface and supertype union as an item of its own', () => {
		for (const { modules } of emitted) {
			expect(modules[0]!.items.filter((item) => item.kind === 'interface').length).toBeGreaterThan(0);
			const texts = modules.flatMap(({ items }) => items.flatMap((item) => (item.kind === 'verbatim' ? [item.text] : [])));
			expect(texts.filter((text) => /^export interface \w+ \{\s*readonly \$type: TSKindId\./m.test(text))).toEqual([]);
			expect(texts.filter((text) => /^export type \w+ =\s*\n\s*\|/m.test(text))).toEqual([]);
		}
	});
}, FULL_PIPELINE_TIMEOUT);

describe('the verbatim type walker', () => {
	const interfaceOf = (members: { name: string; type: TypeExpression }[]): TypesItem => ({ kind: 'interface', name: 'Node', exported: true, members: members.map((member) => ({ ...member, readonly: true })) });

	it('sees a verbatim type in a supertype alias or a namespace member', () => {
		const alias: TypesItem = { kind: 'typeAlias', name: 'Choice', exported: true, type: unionType([typeIdentifier('A'), verbatimType('B')]) };
		const namespace: TypesItem = { kind: 'namespace', name: 'Node', exported: true, members: [{ kind: 'typeAlias', name: 'Kind', exported: true, type: verbatimType('K') }] };
		expect(verbatimSites([alias, namespace])).toEqual(['alias Choice/alias', 'namespace Kind/alias']);
	});

	it('allows an accessor only as the blank arm read, and refuses any other verbatim function return', () => {
		const blank = functionType(unionType([verbatimType('Input'), predefinedType('undefined')]));
		const other = functionType(verbatimType('Input'));
		const inAlias: TypesItem = { kind: 'typeAlias', name: 'Choice', exported: true, type: blank };
		const inNamespace: TypesItem = { kind: 'namespace', name: 'Node', exported: true, members: [{ kind: 'typeAlias', name: 'Kind', exported: true, type: blank }] };
		expect(verbatimSites([inAlias, inNamespace]).filter((site) => !FACTORY_TEXT_SITES.has(site))).toEqual(['alias Choice/blank-arm', 'namespace Kind/blank-arm']);
		expect(verbatimSites([interfaceOf([{ name: 'a', type: blank }])]).every((site) => FACTORY_TEXT_SITES.has(site))).toBe(true);
		expect(verbatimSites([interfaceOf([{ name: 'a', type: other }])]).filter((site) => !FACTORY_TEXT_SITES.has(site))).toEqual(['accessor/function']);
		expect(verbatimSites([interfaceOf([{ name: '__slotHints__', type: objectType([{ name: 'a', type: genericType('SlotHint', arrayType(verbatimType('X'))) }]) }])])).toEqual(['__slotHints__/SlotHint#0']);
	});
});
