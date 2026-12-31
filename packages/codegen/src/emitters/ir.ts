import type { NodeMap } from '../compiler/types.ts';
import { irPlanOf, type IrMember } from '../compiler/model/ir-surface.ts';
import type { TypesEmitInput } from './inputs/types.ts';
import { genericType, typeofType } from './type-expression.ts';
import { booleanValue, callValue, nameValue, stringValue } from './value-expression.ts';
import { groupTypeOf, IR_TYPE, irModuleOf, withMembers, type BuilderSurface, type Member, type Ref } from './overlays/module.ts';

const SURFACE_NOTE: Readonly<Record<BuilderSurface, string>> = {
	loose: "The default engine's builder namespace: an entry takes loose input and coerces it.",
	strict: "The strict engine's builder namespace: an entry takes built nodes, never text to coerce."
};

const IR_NOTE = [
	'`ir.*`: flat namespace: every grammar kind exposed as `ir.<camelCaseKind>`.',
	'`ir.<supertype>.*`: grouped namespaces: each member re-keyed by its supertype-stripped short name (e.g. `ir.expression.binary` === `ir.binaryExpression`).'
];

export interface BuilderNamespace {
	readonly ref: Ref;
	readonly groups: ReadonlyMap<string, Ref>;
}

export function builderNamespaceOf(nodeMap: NodeMap, refOf: (member: IrMember) => Ref): BuilderNamespace {
	const plan = irPlanOf(nodeMap);
	const entry = (member: IrMember): Member => ({ key: member.key, ref: refOf(member) });
	const rooted = (ref: Ref, kind: string): Ref => ({ ...ref, value: callValue(nameValue('namedRoot'), ref.value, stringValue(kind)) });
	const root = (member: IrMember): Member => {
		const ref = refOf(member);
		return { key: member.key, ref: ref.local === undefined ? ref : rooted(ref, member.node.kind) };
	};
	const groups = new Map<string, Ref>();
	const ref = withMembers(undefined, false, [
		...plan.bundles.map(root),
		...plan.variantParents.map((parent) => root({ key: parent.key, node: parent.node, factory: parent.key })),
		...plan.keywords.map(root),
		...plan.ownText.map(root),
		...plan.patterns.map(root),
		...plan.groups.map((group) => {
			const members = withMembers(undefined, false, group.members.map(entry));
			groups.set(group.key, members);
			return { key: group.key, ref: rooted({ ...members, type: groupTypeOf(group.key) }, group.node.kind) };
		})
	]);
	return { ref, groups };
}

export function irEntryModule(surface: BuilderSurface, asksSurface: boolean): TypesEmitInput {
	return {
		items: [
			{ kind: 'import', source: './factories/overlays/ir.js', typeOnly: false, specifiers: [{ name: 'builderNamespace' }, { name: IR_TYPE, typeOnly: true }] },
			{ kind: 'namespaceImport', source: `./factories/${surface}.js`, name: 'builders', typeOnly: false },
			{
				kind: 'constant',
				name: 'ir',
				exported: true,
				type: genericType(IR_TYPE, typeofType('builders')),
				value: callValue(nameValue('builderNamespace'), nameValue('builders'), ...(asksSurface ? [booleanValue(surface === 'loose')] : [])),
				comment: [...IR_NOTE, SURFACE_NOTE[surface]]
			}
		]
	};
}

export function irModulePath(surface: BuilderSurface): string {
	return `${irModuleOf(surface)}.ts`;
}
