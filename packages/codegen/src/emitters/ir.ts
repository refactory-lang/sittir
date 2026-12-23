import type { NodeMap } from '../compiler/types.ts';
import { irPlanOf, type IrMember } from '../compiler/model/ir-surface.ts';
import { GENERATED_HEADER } from '../util/generated-source.ts';
import { groupTypeOf, IR_TYPE, irModuleOf, withMembers, type BuilderSurface, type Member, type Ref } from './overlays/module.ts';

const SURFACE_NOTE: Readonly<Record<BuilderSurface, string>> = {
	loose: "// The default engine's builder namespace: an entry takes loose input and coerces it.",
	strict: "// The strict engine's builder namespace: an entry takes built nodes, never text to coerce."
};

export interface BuilderNamespace {
	readonly ref: Ref;
	readonly groups: ReadonlyMap<string, Ref>;
}

export function builderNamespaceOf(nodeMap: NodeMap, refOf: (member: IrMember) => Ref): BuilderNamespace {
	const plan = irPlanOf(nodeMap);
	const entry = (member: IrMember): Member => ({ key: member.key, ref: refOf(member) });
	const groups = new Map<string, Ref>();
	const ref = withMembers(undefined, false, [
		...plan.bundles.map(entry),
		...plan.variantParents.map((parent) => entry({ key: parent.key, node: parent.node, factory: parent.key })),
		...plan.keywords.map(entry),
		...plan.ownText.map(entry),
		...plan.patterns.map(entry),
		...plan.groups.map((group) => {
			const members = withMembers(undefined, false, group.members.map(entry));
			groups.set(group.key, members);
			return { key: group.key, ref: { ...members, type: groupTypeOf(group.key) } };
		})
	]);
	return { ref, groups };
}

export function emitIrModule(surface: BuilderSurface, asksSurface: boolean): string {
	return [
		GENERATED_HEADER,
		'//',
		'// `ir.*`: flat namespace: every grammar kind exposed as `ir.<camelCaseKind>`.',
		'// `ir.<supertype>.*`: grouped namespaces: each member re-keyed by its',
		'//   supertype-stripped short name (e.g. `ir.expression.binary` === `ir.binaryExpression`).',
		'//',
		SURFACE_NOTE[surface],
		'',
		`import { builderNamespace, type ${IR_TYPE} } from './factories/overlays/ir.js';`,
		`import * as builders from './factories/${surface}.js';`,
		'',
		`export const ir: ${IR_TYPE}<typeof builders> = builderNamespace(builders${asksSurface ? `, ${surface === 'loose'}` : ''});`,
		''
	].join('\n');
}

export function irModulePath(surface: BuilderSurface): string {
	return `${irModuleOf(surface)}.ts`;
}
