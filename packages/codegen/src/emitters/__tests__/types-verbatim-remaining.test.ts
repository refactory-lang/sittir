import { FromEmitter } from '../from.ts';
import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import type { PropertyName, PropertySignature, TypeExpression } from '../inputs/type-expression.ts';
import type { InterfaceItem, NamespaceMember, TypesEmitInput, TypesItem } from '../inputs/types.ts';
import { signatureTypes, typeParameterTypes } from '../type-references.ts';
import { builderNamespaceFiles } from '../overlays/builder-namespace.ts';
import { collectPolymorphWires } from '../../compiler/model/polymorphs.ts';
import { verbatimValueTexts } from '../value-expression.ts';
import { emitTypesModules } from '../types.ts';
import { arrayType, functionType, genericType, keyofType, objectType, predefinedType, typeIdentifier, unionType, verbatimType, verbatimTypeTexts } from '../type-expression.ts';

const SETTER_AND_LIST_TEXT_SITES = ['__slotHints__/SlotHint#0', '__slotHints__/Exclude#0', '__slotHints__/ListViewHint#0', '__inputHints__/NonEmptyArray#0', 'accessor of node.trailingComma/blank-arm', 'accessor of node.terminator/blank-arm', 'accessor of node.leadingVert/blank-arm'];

const SURFACE_MAIN_TYPE_SITES = [
	'$type/member',
	'$snapshot/Snapshot#0',
	'extends[1] Bound/BoundOf#0',
	'extends[1] BoundSurface/BoundOf#0',
	'extends[1] Parsed/ParsedOf#0',
	'extends[1] ParsedSurface/ParsedOf#0',
	'extends[2] Bound/BoundOf#0',
	'extends[2] Parsed/ParsedOf#0',
	'namespace[1] Bound/FlatShapesOf#1',
	'namespace[1] Parsed/FlatShapesOf#1',
	'namespace[1] Bound/BranchShapesOf#1',
	'namespace[1] Parsed/BranchShapesOf#1'
];

const SURFACE_MEMBER_TEXT_SITES = ['member text[1] of Bound', 'member text[1] of Parsed'];

const SURFACE_ARGUMENT_ROW_SITES = ['namespace[1] BuildArgs/alias', 'namespace[1] LooseArgs/alias', 'namespace[2] BuildArgs/alias', 'namespace[2] LooseArgs/alias'];

const SPELLING_MEMBER_SITES = ['namespace[1] Options/alias'];

const FACTORY_TEXT_SITES = new Set<string>([...SETTER_AND_LIST_TEXT_SITES, ...SURFACE_MAIN_TYPE_SITES, ...SURFACE_MEMBER_TEXT_SITES, ...SURFACE_ARGUMENT_ROW_SITES, ...SPELLING_MEMBER_SITES]);

const isBlankArmRead = (type: TypeExpression): boolean =>
	type.kind === 'unionType' && type.members.length === 2 && type.members[0]!.kind === 'verbatimType' && type.members[1]!.kind === 'predefinedType' && type.members[1]!.name === 'undefined';

const typesOf = ({ type, write }: PropertySignature): readonly TypeExpression[] => (write === undefined ? [type] : [type, write]);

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
			return type.members.flatMap(typesOf).flatMap((member) => locations(member, top, context));
		case 'tupleType':
			return type.elements.flatMap((element) => locations(element, top, context));
		case 'arrayType':
			return locations(type.element, top, context);
		case 'restType':
		case 'tupleParameter':
		case 'readonlyType':
		case 'parenthesizedType':
		case 'keyofType':
			return locations(type.type, top, context);
		case 'lookupType':
			return [type.type, type.indexType].flatMap((part) => locations(part, top, context));
		case 'functionType':
			return isBlankArmRead(type.returnType) ? [`${top}/blank-arm`] : locations(type.returnType, top, 'function');
		case 'predefinedType':
		case 'typeIdentifier':
		case 'qualifiedIdentifier':
		case 'literalType':
		case 'typeofType':
			return [];
	}
}

const topOf = (name: string, owner: InterfaceItem): string => {
	if (name.startsWith('__') || name.startsWith('$')) return name;
	return owner.members.some((member) => member.name === '$type') ? 'accessor of node' : `accessor of ${owner.name}`;
};

const namingAccessor = (site: string, name: PropertyName): string =>
	site === 'accessor of node/blank-arm' && typeof name === 'string' ? `accessor of node.${name}/blank-arm` : site;

function verbatimSites(items: readonly (TypesItem | NamespaceMember)[], depth = 0): string[] {
	const at = depth === 0 ? '' : `[${depth}]`;
	return items.flatMap((item) => {
		const constraints = item.kind === 'interface' || item.kind === 'typeAlias' ? typeParameterTypes(item.typeParameters).flatMap((type) => locations(type, `constraint of ${item.name}`, 'alias')) : [];
		if (item.kind === 'interface')
			return [
				...constraints,
				...item.members.flatMap((member) => typesOf(member).flatMap((type) => locations(type, typeof member.name === 'string' ? topOf(member.name, item) : `accessor of ${item.name}`, 'member')).map((site) => namingAccessor(site, member.name))),
				...(item.extends ?? []).flatMap((type) => locations(type, `extends${at} ${item.name}`, 'alias')),
				...((item.verbatimMembers ?? []).length > 0 ? [`member text${at} of ${item.name}`] : [])
			];
		if (item.kind === 'typeAlias')
			return [...locations(item.type, depth === 0 ? `alias ${item.name}` : `namespace${at} ${item.name}`, 'alias'), ...constraints];
		if (item.kind === 'namespace') return verbatimSites(item.members, depth + 1);
		return [];
	});
}

const ITEM_KINDS: ReadonlySet<string> = new Set(['import', 'namespaceImport', 'exportStar', 'typeAlias', 'interface', 'enum', 'namespace', 'lookupTable', 'kindNameReader', 'builderNamespace', 'exportTypes', 'exportFrom', 'constant', 'text', 'function']);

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

	it('carries every module as items that each name a declaration, an import or an export', () => {
		for (const { modules } of emitted) {
			expect(modules[0]!.items.filter((item) => item.kind === 'interface').length).toBeGreaterThan(0);
			expect(modules.flatMap(({ items }) => items.filter((item) => !ITEM_KINDS.has(item.kind)))).toEqual([]);
			expect(modules.map(({ items }) => items[0]!.kind)).toEqual(['import', 'import']);
		}
	});
}, FULL_PIPELINE_TIMEOUT);

describe('the verbatim type walker', () => {
	const interfaceOf = (members: { name: string; type: TypeExpression }[]): TypesItem => ({ kind: 'interface', name: 'Node', exported: true, members: members.map((member) => ({ ...member, readonly: true })) });

	it('sees a verbatim type in a supertype alias or a namespace member', () => {
		const alias: TypesItem = { kind: 'typeAlias', name: 'Choice', exported: true, type: unionType([typeIdentifier('A'), verbatimType('B')]) };
		const namespace: TypesItem = { kind: 'namespace', name: 'Node', exported: true, members: [{ kind: 'typeAlias', name: 'Kind', exported: true, type: verbatimType('K') }] };
		expect(verbatimSites([alias, namespace])).toEqual(['alias Choice/alias', 'namespace[1] Kind/alias']);
	});

	it('names the owner of an accessor, so a blank-arm read on an unrelated interface is not a permitted site', () => {
		const blank = functionType(unionType([verbatimType('X'), predefinedType('undefined')]));
		const node: TypesItem = { kind: 'interface', name: 'Node', exported: true, members: [{ name: '$type', readonly: true, type: typeIdentifier('K') }, { name: 'trailingComma', readonly: true, type: blank }] };
		const unrelated: TypesItem = { kind: 'interface', name: 'Unrelated', exported: true, members: [{ name: 'a', readonly: true, type: blank }] };
		expect(verbatimSites([node]).filter((site) => !FACTORY_TEXT_SITES.has(site))).toEqual([]);
		expect(verbatimSites([unrelated]).filter((site) => !FACTORY_TEXT_SITES.has(site))).toEqual(['accessor of Unrelated/blank-arm']);
	});

	it('permits a blank-arm read only on an accessor of a blank-armed slot', () => {
		const blank = functionType(unionType([verbatimType('X'), predefinedType('undefined')]));
		const node: TypesItem = { kind: 'interface', name: 'Node', exported: true, members: [{ name: '$type', readonly: true, type: typeIdentifier('K') }, { name: 'unrelated', readonly: true, type: blank }] };
		expect(verbatimSites([node]).filter((site) => !FACTORY_TEXT_SITES.has(site))).toEqual(['accessor of node.unrelated/blank-arm']);
	});

	it('tells a nested namespace from the kind namespace, and sees heritage arguments, constraints and keyof operands', () => {
		const nested: TypesItem = { kind: 'namespace', name: 'Outer', exported: true, members: [{ kind: 'namespace', name: 'Inner', exported: true, members: [{ kind: 'typeAlias', name: 'Options', exported: true, type: verbatimType('X') }] }] };
		expect(verbatimSites([nested])).toEqual(['namespace[2] Options/alias']);
		const heritage: TypesItem = { kind: 'interface', name: 'Bound', exported: true, extends: [genericType('BoundOf', keyofType(verbatimType('A | B')))], members: [] };
		expect(verbatimSites([heritage])).toEqual(['extends Bound/BoundOf#0']);
		const constrained: TypesItem = { kind: 'typeAlias', name: 'T', exported: true, typeParameters: [{ name: 'K', constraint: verbatimType('C') }], type: typeIdentifier('K') };
		expect(verbatimSites([constrained])).toEqual(['constraint of T/alias']);
		expect(verbatimSites([{ kind: 'interface', name: 'T', exported: true, typeParameters: [{ name: 'K', constraint: verbatimType('C') }], members: [] }])).toEqual(['constraint of T/alias']);
	});

	it('sees what a member takes as well as what it gives', () => {
		const pair = { name: 'x', type: typeIdentifier('A'), write: verbatimType('B') };
		expect(verbatimSites([{ kind: 'interface', name: 'Slots', exported: true, members: [pair, { name: 'nested', type: objectType([pair]) }] }])).toEqual(['accessor of Slots/member', 'accessor of Slots/member']);
	});

	it('allows an accessor only as the blank arm read, and refuses any other verbatim function return', () => {
		const blank = functionType(unionType([verbatimType('Input'), predefinedType('undefined')]));
		const other = functionType(verbatimType('Input'));
		const inAlias: TypesItem = { kind: 'typeAlias', name: 'Choice', exported: true, type: blank };
		const inNamespace: TypesItem = { kind: 'namespace', name: 'Node', exported: true, members: [{ kind: 'typeAlias', name: 'Kind', exported: true, type: blank }] };
		expect(verbatimSites([inAlias, inNamespace]).filter((site) => !FACTORY_TEXT_SITES.has(site))).toEqual(['alias Choice/blank-arm', 'namespace[1] Kind/blank-arm']);
		expect(verbatimSites([interfaceOf([{ name: '$type', type: typeIdentifier('K') }, { name: 'trailingComma', type: blank }])]).every((site) => FACTORY_TEXT_SITES.has(site))).toBe(true);
		expect(verbatimSites([interfaceOf([{ name: '$type', type: typeIdentifier('K') }, { name: 'a', type: other }])]).filter((site) => !FACTORY_TEXT_SITES.has(site))).toEqual(['accessor of node/function']);
		expect(verbatimSites([interfaceOf([{ name: '__slotHints__', type: objectType([{ name: 'a', type: genericType('SlotHint', arrayType(verbatimType('X'))) }]) }])])).toEqual(['__slotHints__/SlotHint#0']);
	});
});

const OVERLAY_TEXT_SITES = ['routes Routes/member', 'ir builderNamespace/value', 'routes text combinators', 'loose text seated builders', 'strict text seated builders'];

function overlayTextSites(modules: Readonly<Record<string, TypesEmitInput>>): string[] {
	return Object.entries(modules).flatMap(([path, input]) => {
		const module = path.replace('factories/overlays/', '').replace('factories/', '').replace('.ts', '');
		return input.items.flatMap((item) => {
			if (item.kind === 'interface') return item.members.some((member) => verbatimTypeTexts(member.type).length > 0) ? [`${module} ${item.name}/member`] : [];
			if (item.kind === 'builderNamespace') return item.decls.some((decl) => verbatimValueTexts(decl.value).length > 0) ? [`${module} ${item.name}/value`] : [];
			if (item.kind === 'text') return [`${module} text ${item.site}`];
			return [];
		});
	});
}

describe('the overlay module inputs', async () => {
	const emittedOverlays = await Promise.all(
		['rust', 'typescript'].map(async (grammar) => {
			const { nodeMap } = await emitReadyModel(grammar);
			return builderNamespaceFiles({ nodeMap, wires: collectPolymorphWires(nodeMap) }).modules;
		})
	);

	it('carries text only in the sub-builder function types, the verbatim values of the locals and the combinator bodies', () => {
		const all = new Set<string>();
		for (const modules of emittedOverlays) {
			const found = overlayTextSites(modules);
			expect(found.filter((site) => !OVERLAY_TEXT_SITES.includes(site))).toEqual([]);
			found.forEach((site) => all.add(site));
		}
		expect([...all].sort()).toEqual([...OVERLAY_TEXT_SITES].sort());
	});

	it('opens each module with its imports and holds no item that is source text', () => {
		for (const modules of emittedOverlays) {
			for (const input of Object.values(modules)) {
				expect(input.items.filter((item) => !ITEM_KINDS.has(item.kind))).toEqual([]);
				expect(input.items[0]!.kind).toMatch(/import|namespaceImport/);
			}
		}
	});
}, FULL_PIPELINE_TIMEOUT);

const COERCE_TEXT_SITES = ['_fromOptionedRows value', '_leafRegistry value', 'text coercer text'];

function coerceTextSites(input: TypesEmitInput): string[] {
	return input.items.flatMap((item) => {
		if (item.kind === 'text') return [`text ${item.site}`];
		if (item.kind === 'constant') return [...(verbatimTypeTexts(item.type).length > 0 ? [`${item.name} type`] : []), ...(verbatimValueTexts(item.value).length > 0 ? [`${item.name} value`] : [])];
		if (item.kind === 'interface') return item.members.some((member) => verbatimTypeTexts(member.type).length > 0) ? [`${item.name} member`] : [];
		return [];
	});
}

function coercerLeaves(input: TypesEmitInput): [writer: string, leaves: number][] {
	return input.items.flatMap((item): [string, number][] => (item.kind === 'function' ? [[item.writer, [...item.overloads, item.implementation].flatMap(signatureTypes).flatMap(verbatimTypeTexts).length]] : []));
}

const COERCER_VERBATIM_LEAVES = { branch: 0, 'field resolver': 0, keyword: 0, 'leaf text': 0, 'rest param': 0 };

describe('the coercer module input', async () => {
	const inputs = await Promise.all(
		['rust', 'typescript'].map(async (grammar) => {
			const { nodeMap, generatedIdTables } = await emitReadyModel(grammar);
			const emitter = new FromEmitter({ grammar, nodeMap, generatedIdTables });
			for (const [kind, node] of nodeMap.nodes) emitter.dispatchNode(kind, node);
			return emitter.finalize();
		})
	);

	it('carries text only at the sites that still write it', () => {
		const all = new Set<string>();
		for (const input of inputs) {
			const found = coerceTextSites(input);
			expect(found.filter((site) => !COERCE_TEXT_SITES.includes(site))).toEqual([]);
			found.forEach((site) => all.add(site));
		}
		expect([...all].sort()).toEqual([...COERCE_TEXT_SITES].sort());
	});

	it('holds each field resolver as an item', () => {
		const text = inputs.flatMap(({ items }) => items.flatMap((item) => (item.kind === 'text' ? [item.text] : []))).join('\n');
		expect(text.match(/^export function \w+\(value: T\.\w+\.LooseConfig\[.*$/gm) ?? []).toEqual([]);
	});

	it('leaves only fold coercers, whose result is still text, as text', () => {
		const text = inputs.flatMap(({ items }) => items.flatMap((item) => (item.kind === 'text' ? [item.text] : []))).join('\n');
		const signatures = text.match(/^export function coerce\w+[<(].*$/gm) ?? [];
		expect(signatures.filter((line) => !/FoldBuilt<|\): ReturnType<typeof F\.\w+> \{$|unknown\[\]|\(\.\.\.input: T\./.test(line)).slice(0, 8)).toEqual([]);
	});

	it('holds each coercer signature as an item, with no type text from any helper', () => {
		const leaves: Record<string, number> = {};
		for (const [writer, count] of inputs.flatMap(coercerLeaves)) leaves[writer] = (leaves[writer] ?? 0) + count;
		expect(leaves).toEqual(COERCER_VERBATIM_LEAVES);
	});
}, FULL_PIPELINE_TIMEOUT);
