import { isBlankVariantName } from '@semmetree/model/variant';
import type { NodeMap } from '../types.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import { splicedEnvelopesOf } from './spliced-envelopes.ts';
import { type IrSurface, type SurfaceFacts } from './surface.ts';
import { findOwnKindEntry } from '@semmetree/model/symbol-table';
import {
	storageNodeOf,
	AbstractAssembledCompound,
	AssembledSupertypeEnvelope,
	AssembledEnum,
	AssembledList,
	AssembledPattern,
	AssembledPunctuation,
	AssembledSupertype,
	FACTORY_NAME_RESERVED,
	isBuilderTextLeaf,
	isDelimiterToken,
	isDepthLeaf,
	isBuilderlessPunctuationLeaf,
	isKindIdStored,
	isNodeRef,
	isSurfaceHiddenIn,
	storageKindOfRef,
	type AssembledNode,
	type TextValueStorage,
	isAuthoredSupertype,
	isNamelessCopy
} from './node-map.ts';
import { collectKindEntries, hasCatalogEntry, type KindEnumEntry } from './kind-discriminant.ts';
import { lowerCamelCase } from './casing.ts';
import { supertypeMemberName } from '../../dsl/arm-names.ts';
import { classifyFactoryEmission, classifyFromEmission, ownTextLeaf } from './shared.ts';
import { subFactoriesOf, variantArmsOf, type SubFactory, type SubFactoryDiagnostic } from './sub-factories.ts';
import { isValidIdent } from '../../util/identifier-shape.ts';

type KindEntries = ReturnType<typeof collectKindEntries>;

export interface IrKeyedNode {
	readonly key: string;
	readonly exportName: string;
	readonly node: AssembledNode;
}

export function bundleKeyedNodes(nodeMap: NodeMap): readonly IrKeyedNode[] {
	return nodeMap.irSurface.bundles;
}

export function ownTextKeyedNodes(nodeMap: NodeMap): readonly IrKeyedNode[] {
	return nodeMap.irSurface.ownText;
}

function irKeyedNodes(nodeMap: NodeMap, kindEntries: KindEntries): IrKeyedNode[] {
	const used = new Set<string>();
	const out: IrKeyedNode[] = [];
	for (const [kind, node] of nodeMap.nodes) {
		if (node.factoryInline) continue;
		if (!node.rawFactoryName || !node.fromFunctionName) continue;
		if (!(storageNodeOf(node) instanceof AbstractAssembledCompound) && !(storageNodeOf(node) instanceof AssembledList)) continue;
		if (storageNodeOf(node) instanceof AbstractAssembledCompound && !(storageNodeOf(node) instanceof AssembledList) && !node.ownSurface) continue;
		if (storageNodeOf(node) instanceof AssembledSupertypeEnvelope) continue;
		if (!hasCatalogEntry(kindEntries, kind)) continue;
		if (classifyFromEmission(kind, node, { nodeMap, kindEntries }) !== 'emit') continue;
		const key = node.irKey;
		if (key === undefined || !isValidIdent(key) || used.has(key)) continue;
		used.add(key);
		out.push({ key, exportName: FACTORY_NAME_RESERVED.has(key) ? `${key}_` : key, node });
	}
	return out;
}

export interface FlattenedVariantRoute {
	readonly name: string;
	readonly child: AssembledNode;
	readonly nestedParentKey?: string;
	readonly default?: true;
	readonly leaf?: true;
	readonly unbuildable?: true;
}

export interface FlattenedVariantParent {
	readonly key: string;
	readonly node: AssembledSupertype;
	readonly variants: readonly FlattenedVariantRoute[];
}

function containersOf(nodeMap: NodeMap): ReadonlyMap<string, ReadonlySet<string>> {
	const out = new Map<string, Set<string>>();
	for (const [kind, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound)) continue;
		for (const slot of nodeStorage.slots) for (const value of slot.values) if (isNodeRef(value)) addReferrer(out, storageKindOfRef(value.node), kind);
	}
	return out;
}
function addReferrer(out: Map<string, Set<string>>, child: string, parent: string): void {
	const set = out.get(child) ?? new Set<string>();
	set.add(parent);
	out.set(child, set);
}

export function hasOneSurface(node: AssembledNode): boolean {
	return isBuilderTextLeaf(node) || storageNodeOf(node) instanceof AssembledPattern || ownTextLeaf(node) !== undefined;
}

export function isFlatLeafOrKeyword(
	kind: string,
	node: AssembledNode,
	kindEntries: ReturnType<typeof collectKindEntries>
): boolean {
	if (!node.userFacing || node.factoryInline) return false;
	if (isDelimiterToken(node) || isNamelessCopy(node)) return false;
	if (!hasOneSurface(node) || (isBuilderTextLeaf(node) && node.surfaceHidden)) return false;
	if (isDepthLeaf(node)) return false;
	if (!node.irKey || !node.rawFactoryName || !isValidIdent(node.irKey)) return false;
	return hasCatalogEntry(kindEntries, kind);
}

export function hasFlatEntry(
	kind: string,
	node: AssembledNode,
	kindEntries: ReturnType<typeof collectKindEntries>
): boolean {
	return isFlatLeafOrKeyword(kind, node, kindEntries) && !node.tokenForm;
}

function flatLeafKindByKey(nodeMap: NodeMap, kindEntries: KindEntries): ReadonlyMap<string, string> {
	const out = new Map<string, string>();
	for (const [kind, node] of nodeMap.nodes) if (isFlatLeafOrKeyword(kind, node, kindEntries)) out.set(node.irKey!, kind);
	return out;
}

export function flattenedVariantParents(nodeMap: NodeMap): readonly FlattenedVariantParent[] {
	return nodeMap.irSurface.flattened;
}

export function otherFormsOf(parent: FlattenedVariantParent, nodeMap: NodeMap): readonly AssembledNode[] {
	const parents = flattenedVariantParents(nodeMap);
	const nested = ({ nestedParentKey }: FlattenedVariantRoute): FlattenedVariantParent | undefined => parents.find(({ key }) => key === nestedParentKey);
	const formsOf = (choice: FlattenedVariantParent): readonly AssembledNode[] => choice.variants.flatMap((route) => (route.nestedParentKey === undefined ? [route.child] : formsOf(nested(route)!)));
	const defaultOf = (choice: FlattenedVariantParent): AssembledNode | undefined => {
		const route = choice.variants.find((variant) => variant.default);
		return route?.nestedParentKey === undefined ? route?.child : defaultOf(nested(route)!);
	};
	const built = defaultOf(parent);
	return [...new Set(formsOf(parent))].filter((form) => form !== built && storageNodeOf(form).storage !== 'kindId');
}

function deriveFlattenedVariantParents(
	nodeMap: NodeMap,
	kindEntries: KindEntries,
	bundles: readonly IrKeyedNode[]
): FlattenedVariantParent[] {
	const taken = new Set(bundles.map((entry) => entry.key));
	const leafKinds = flatLeafKindByKey(nodeMap, kindEntries);
	const out: FlattenedVariantParent[] = [];
	const keyByParent = new Map<string, string>();
	const pending = [...nodeMap.nodes].filter(
		(entry): entry is [string, AssembledSupertype] => {
			const entryStorage = storageNodeOf(entry[1]);
			return entryStorage instanceof AssembledSupertype && entryStorage.declared && entryStorage.subtypes.filter(isNodeRef).length >= 2;
		}
	);
	const routesOf = (kind: string, node: AssembledSupertype): FlattenedVariantRoute[] | 'wait' | null => {
		const routes: FlattenedVariantRoute[] = [];
		let waiting = false;
		for (const ref of node.subtypes.filter(isNodeRef)) {
			const childKind = storageKindOfRef(ref.node);
			const child = nodeMap.nodes.get(childKind);
			const { variant, variantOf, default: isDefault } = ref;
			if (variantOf !== kind || variant === undefined || child === undefined) return null;
			const nestedParentKey = keyByParent.get(childKind);
			const childStorage = storageNodeOf(child);
			const facts = { ...(isDefault ? { default: true as const } : {}), ...(childStorage instanceof AssembledPunctuation && childStorage.unbuildable ? { unbuildable: true as const } : {}) };
			if (nestedParentKey !== undefined) {
				routes.push({ name: lowerCamelCase(variant), child, nestedParentKey, ...facts });
			} else if (child.rawFactoryName !== undefined) {
				routes.push({ name: lowerCamelCase(variant), child, ...facts });
			} else if (storageNodeOf(child) instanceof AssembledSupertype && pending.some(([k]) => k === childKind)) {
				waiting = true;
			} else if (isKindIdStored(child) && !(storageNodeOf(child) instanceof AssembledEnum)) {
				routes.push({ name: lowerCamelCase(variant), child, leaf: true, ...facts });
			} else {
				return null;
			}
		}
		const defaults = routes.filter((route) => route.default);
		if (defaults.length > 1) {
			throw emitShapeFailure({ code: 'arm-default-conflict', message: `arm.default: ${defaults.length} variants of '${kind}' are declared the default (${defaults.map((d) => d.name).join(', ')}); pick one` });
		}
		return waiting ? 'wait' : routes;
	};
	for (let progressed = true; progressed; ) {
		progressed = false;
		for (let i = 0; i < pending.length; i++) {
			const [kind, node] = pending[i]!;
			const routes = routesOf(kind, node);
			if (routes === 'wait') continue;
			pending.splice(i--, 1);
			progressed = true;
			if (routes === null) continue;
			const key = node.irKey;
			if (key === undefined) throw new Error(`ir: the supertype '${kind}' has no ir key`);
			if (!isValidIdent(key) || taken.has(key)) continue;
			const leafKind = leafKinds.get(key);
			if (leafKind !== undefined) throw emitShapeFailure({ code: 'ir-key-collision', message: `ir: '${kind}' and the leaf '${leafKind}' both take the key '${key}'` });
			taken.add(key);
			keyByParent.set(kind, key);
			out.push({ key, node, variants: routes });
		}
	}
	return out;
}

export function isHoistedCompound(node: AssembledNode): boolean {
	return (
		storageNodeOf(node) instanceof AbstractAssembledCompound && !(storageNodeOf(node) instanceof AssembledList) && !node.ownSurface
	);
}

export interface AliasWire {
	readonly name: string;
	readonly child: AssembledNode;
}

export function variantAliasWires(
	node: AssembledNode,
	nodeMap: NodeMap,
	isEmitted: (kind: string) => boolean,
	subs: readonly SubFactory[]
): readonly AliasWire[] {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AbstractAssembledCompound)) return [];
	const claimedNames = new Set(subs.map((s) => s.name));
	const claimedKinds = new Set(subs.flatMap((s) => (s.arm.via === 'node' ? [s.arm.child.kind] : [])));
	const aliases: AliasWire[] = [];
	for (const variantChild of nodeStorage.variantChildKinds) {
		if (isBlankVariantName(variantChild.name)) continue;
		const visible = variantChild.kind;
		const child = nodeMap.nodes.get(visible) ?? nodeMap.nodes.get(`_${visible}`);
		if (child === undefined || child.rawFactoryName === undefined) continue;
		if (!isEmitted(child.kind) || claimedKinds.has(child.kind)) continue;
		const name = lowerCamelCase(variantChild.name);
		if (claimedNames.has(name)) continue;
		aliases.push({ name, child });
	}
	return aliases;
}

export function isNamespaceArm(sub: SubFactory): boolean {
	if (sub.arm.via !== 'node' || sub.arm.path.length !== 0) return false;
	const child = storageNodeOf(sub.arm.child);
	return child instanceof AssembledSupertype && child.defaultVariantSubtype === undefined;
}

export interface FormRoute {
	readonly name: string;
	readonly child: AssembledNode;
	readonly seat?: string;
	readonly forms?: readonly FormRoute[];
}

export function buildsHost(route: FormRoute): boolean {
	return route.seat !== undefined;
}

interface HostRoute extends FormRoute {
	readonly via: 'arm' | 'alias' | 'value';
	readonly form: boolean;
}

function valueKindOf(host: AssembledNode, name: string, storage: TextValueStorage, nodeMap: NodeMap): AssembledNode {
	const node = storage.via === 'kindId' ? nodeMap.nodes.get(storage.kind) : undefined;
	if (node === undefined) throw new Error(`ir surface: the value form '${host.kind}.${name}' stores no kind of its own to test`);
	return node;
}

export function armIsForm(host: AssembledNode, sub: SubFactory, kindEntries: ArmRoutes['kindEntries']): boolean {
	if (sub.arm.variantOf !== host.kind) return false;
	if (sub.arm.via !== 'value') return true;
	const row = sub.arm.storage.via === 'kindId' ? findOwnKindEntry(kindEntries, sub.arm.storage.kind) : undefined;
	return row !== undefined && row.anon !== true;
}

function hostRouteOf(host: AssembledNode, sub: SubFactory, kindEntries: ArmRoutes['kindEntries'], nodeMap: NodeMap): HostRoute | undefined {
	const form = armIsForm(host, sub, kindEntries);
	const seat = sub.slot.propertyName;
	if (sub.arm.via === 'value') return form ? { name: sub.name, child: valueKindOf(host, sub.name, sub.arm.storage, nodeMap), seat, via: 'value', form } : undefined;
	return sub.arm.path.length === 0 && !isNamespaceArm(sub) ? { name: sub.name, child: sub.arm.child, seat, via: 'arm', form } : undefined;
}

function hostRoutesOf(set: ArmRouteSet, kindEntries: ArmRoutes['kindEntries'], nodeMap: NodeMap): readonly HostRoute[] {
	const arms = set.subs.flatMap((sub) => hostRouteOf(set.node, sub, kindEntries, nodeMap) ?? []);
	return [...arms, ...set.aliases.map((alias): HostRoute => ({ name: alias.name, child: alias.child, via: 'alias', form: true }))];
}

function nestedFormsOf(set: ArmRouteSet, prefix: string, child: AssembledNode, armRoutes: ArmRoutes, nodeMap: NodeMap): readonly FormRoute[] {
	const childSet = armRoutes.byKind.get(child.kind);
	if (childSet === undefined) return [];
	return childSet.subs.flatMap((inner): FormRoute[] => {
		const name = `${prefix}$${inner.name}`;
		if ((inner.arm.via === 'node' && inner.arm.path.length > 0) || !set.subs.some((sub) => sub.name === name)) return [];
		const route = hostRouteOf(childSet.node, inner, armRoutes.kindEntries, nodeMap);
		return route?.form === true ? [formRouteOf(set, route, name, armRoutes, nodeMap)] : [];
	});
}

function formRouteOf(set: ArmRouteSet, route: HostRoute, entry: string, armRoutes: ArmRoutes, nodeMap: NodeMap): FormRoute {
	const forms = route.via === 'arm' ? nestedFormsOf(set, entry, route.child, armRoutes, nodeMap) : [];
	return { name: route.name, child: route.child, ...(route.seat === undefined ? {} : { seat: route.seat }), ...(forms.length === 0 ? {} : { forms }) };
}

function deriveFormRoutes(armRoutes: ArmRoutes, nodeMap: NodeMap): ReadonlyMap<string, readonly FormRoute[]> {
	const routes = new Map<string, readonly FormRoute[]>();
	for (const set of armRoutes.byKind.values()) {
		const forms = hostRoutesOf(set, armRoutes.kindEntries, nodeMap).filter((route) => route.form);
		if (forms.length > 0) routes.set(set.node.kind, forms.map((route) => formRouteOf(set, route, route.name, armRoutes, nodeMap)));
	}
	return routes;
}

export function formRoutesOf(nodeMap: NodeMap): ReadonlyMap<string, readonly FormRoute[]> {
	return nodeMap.irSurface.formRoutes;
}

export function seatedFormKinds(nodeMap: NodeMap): ReadonlySet<string> {
	const surface = nodeMap.irSurface;
	const flattenedByKind = new Map(surface.flattened.map((parent) => [parent.node.kind, parent]));
	const flattenedByKey = new Map(surface.flattened.map((parent) => [parent.key, parent]));
	const roots = new Map<string, AssembledNode>();
	for (const node of nodeMap.nodes.values()) {
		const path = node.builderPath;
		if (path?.length === 1) roots.set(path[0]!, node);
	}
	const hopOf = (host: AssembledNode, name: string): { readonly child: AssembledNode; readonly seated: boolean } | undefined => {
		const variant = flattenedByKind.get(host.kind)?.variants.find((route) => route.name === name);
		if (variant !== undefined) return { child: variant.nestedParentKey === undefined ? variant.child : flattenedByKey.get(variant.nestedParentKey)!.node, seated: false };
		const set = surface.armRoutes.byKind.get(host.kind);
		const route = set === undefined ? undefined : hostRoutesOf(set, surface.armRoutes.kindEntries, nodeMap).find((candidate) => candidate.name === name);
		return route === undefined ? undefined : { child: route.child, seated: buildsHost(route) };
	};
	const seated = new Set<string>();
	for (const node of nodeMap.nodes.values()) {
		const path = node.builderPath;
		if (path === undefined || path.length < 2) continue;
		let host = roots.get(path[0]!);
		let throughSeat = false;
		for (const name of path.slice(1)) {
			const hop = host === undefined ? undefined : hopOf(host, name);
			if (hop === undefined) throw emitShapeFailure({ code: 'builder-path-unreachable', message: `ir surface: '${node.kind}' has the builder path '${path.join('.')}', which no route reaches` });
			throughSeat ||= hop.seated;
			host = hop.child;
		}
		if (host !== node) throw emitShapeFailure({ code: 'builder-path-mismatch', message: `ir surface: the builder path '${path.join('.')}' of '${node.kind}' builds '${host?.kind}'` });
		if (throughSeat) seated.add(node.kind);
	}
	return seated;
}

export interface ArmRouteSet {
	readonly parentKey: string;
	readonly node: AssembledNode;
	readonly candidates: readonly SubFactory[];
	readonly subs: readonly SubFactory[];
	readonly aliases: readonly AliasWire[];
	readonly diagnostics: readonly SubFactoryDiagnostic[];
	readonly mismatched: readonly SubFactory[];
}

export interface ArmRoutes {
	readonly kindEntries: readonly KindEnumEntry[];
	readonly isEmitted: (kind: string) => boolean;
	readonly keyByKind: ReadonlyMap<string, string>;
	readonly bundledKinds: ReadonlySet<string>;
	readonly flattened: ReadonlyMap<string, FlattenedVariantParent>;
	readonly byKind: ReadonlyMap<string, ArmRouteSet>;
}

export function armRoutesOf(nodeMap: NodeMap): ArmRoutes {
	return nodeMap.irSurface.armRoutes;
}

function deriveArmRoutes(
	nodeMap: NodeMap,
	kindEntries: KindEntries,
	bundles: readonly IrKeyedNode[],
	flattenedParents: readonly FlattenedVariantParent[]
): ArmRoutes {
	const isEmitted = (kind: string): boolean => {
		const node = nodeMap.nodes.get(kind);
		return node !== undefined && classifyFactoryEmission(kind, node, { nodeMap, kindEntries }) === 'emit';
	};
	const keyByKind = new Map(bundles.map((e) => [e.node.kind, e.exportName]));
	const bundledKinds = new Set(keyByKind.keys());
	for (const [kind, node] of nodeMap.nodes) {
		if (!isHoistedCompound(node) || node.factoryName === undefined || !isValidIdent(node.factoryName)) continue;
		if (node.rawFactoryName === undefined || !isEmitted(kind) || keyByKind.has(kind)) continue;
		keyByKind.set(kind, node.factoryName);
	}
	const flattened = new Map(flattenedParents.map((parent) => [parent.node.kind, parent]));
	for (const { key, node } of flattened.values()) if (!keyByKind.has(node.kind)) keyByKind.set(node.kind, key);

	const byKind = new Map<string, ArmRouteSet>();
	const seen = new Set<string>();
	const visiting = new Set<string>();
	const hasArms = (kind: string): ArmRouteSet | undefined => {
		const set = byKind.get(kind);
		return set !== undefined && (set.subs.length > 0 || set.aliases.length > 0) ? set : undefined;
	};

	const visit = (node: AssembledNode): void => {
		if (seen.has(node.kind) || visiting.has(node.kind)) return;
		const parentKey = keyByKind.get(node.kind);
		if (parentKey === undefined) {
			seen.add(node.kind);
			return;
		}
		const set = subFactoriesOf(node, nodeMap, { isEmitted });
		visiting.add(node.kind);
		for (const sub of set.entries) {
			if (sub.arm.via === 'node') visit(sub.arm.child);
		}
		visiting.delete(node.kind);
		const mismatched: SubFactory[] = [];
		const subs = set.entries.filter((sub) => {
			if (sub.arm.via === 'value') return true;
			if (sub.arm.path.length > 0) {
				const emitted = hasArms(sub.arm.child.kind);
				const step = sub.arm.path[0]!;
				const child = sub.arm.child;
				const childStorage = storageNodeOf(child);
				const present =
					emitted !== undefined
						? emitted.subs.some((e) => e.name === step) || emitted.aliases.some((a) => a.name === step)
						: childStorage instanceof AssembledSupertype && variantArmsOf(childStorage).some((arm) => arm.name === step);
				if (!present) {
					mismatched.push(sub);
					return false;
				}
				return keyByKind.has(child.kind);
			}
			return !isNamespaceArm(sub) || keyByKind.has(sub.arm.child.kind);
		});
		const aliases = variantAliasWires(node, nodeMap, isEmitted, subs);
		visiting.add(node.kind);
		for (const alias of aliases) visit(alias.child);
		visiting.delete(node.kind);
		byKind.set(node.kind, { parentKey, node, candidates: set.entries, subs, aliases, diagnostics: set.diagnostics, mismatched });
		seen.add(node.kind);
	};

	for (const node of nodeMap.nodes.values()) visit(node);
	return { kindEntries, isEmitted, keyByKind, bundledKinds, flattened, byKind };
}

export interface IrMember {
	readonly key: string;
	readonly node: AssembledNode;
	readonly factory: string;
}

export interface IrGroup {
	readonly key: string;
	readonly node: AssembledSupertype;
	readonly members: readonly IrMember[];
}

export interface IrVariantParent {
	readonly key: string;
	readonly node: AssembledSupertype;
}

export interface IrPlan {
	readonly groups: readonly IrGroup[];
	readonly variantParents: readonly IrVariantParent[];
	readonly bundles: readonly IrMember[];
	readonly keywords: readonly IrMember[];
	readonly ownText: readonly IrMember[];
	readonly patterns: readonly IrMember[];
}

export function irPlanOf(nodeMap: NodeMap): IrPlan {
	return nodeMap.irSurface.plan;
}

export function memberKeyFor(memberKind: string, supertypeKind: string): string {
	return lowerCamelCase(supertypeMemberName(memberKind, supertypeKind));
}

function deriveIrPlan(
	nodeMap: NodeMap,
	kindEntries: KindEntries,
	bundles: readonly IrKeyedNode[],
	ownText: readonly IrKeyedNode[],
	flattenedParents: readonly FlattenedVariantParent[]
): IrPlan {
	const bundleKeyByKind = new Map(bundles.map((e) => [e.node.kind, e.exportName]));
	const flatKeys = new Set([...bundles, ...ownText].map((entry) => entry.key));
	for (const [kind, node] of nodeMap.nodes) if (isFlatLeafOrKeyword(kind, node, kindEntries)) flatKeys.add(node.irKey!);
	const flattenedKinds = new Set(flattenedParents.map((parent) => parent.node.kind));
	const flattenedKeyByKind = new Map(flattenedParents.map((parent) => [parent.node.kind, parent.key] as const));
	const usedGroupNames = new Set<string>();

	const groups: IrGroup[] = [];
	for (const [kind, node] of nodeMap.nodes) {
		if (node.modelType === 'alias' || !isAuthoredSupertype(node) || flattenedKinds.has(kind)) continue;
		const groupName = node.irKey;
		if (groupName === undefined || !isValidIdent(groupName) || usedGroupNames.has(groupName)) continue;
		const members: IrMember[] = [];
		const usedMemberKeys = new Set<string>();
		for (const subKind of node.subtypeNames) {
			const sub = nodeMap.nodes.get(subKind);
			if (!sub) continue;
			if (isSurfaceHiddenIn(subKind, nodeMap) && !isBuilderTextLeaf(sub)) continue;
			const flattenedKey = flattenedKeyByKind.get(subKind);
			if (flattenedKey !== undefined) {
				const memberKey = memberKeyFor(subKind, kind);
				if (!isValidIdent(memberKey) || usedMemberKeys.has(memberKey)) continue;
				usedMemberKeys.add(memberKey);
				members.push({ key: memberKey, node: sub, factory: flattenedKey });
				continue;
			}
			if (sub.factoryInline) continue;
			if (!sub.rawFactoryName) continue;
			if (storageNodeOf(sub) instanceof AssembledSupertype || isBuilderlessPunctuationLeaf(sub)) continue;
			if ((storageNodeOf(sub) instanceof AbstractAssembledCompound || storageNodeOf(sub) instanceof AssembledList) && !hasOneSurface(sub) && !bundleKeyByKind.has(subKind))
				continue;
			if (!hasCatalogEntry(kindEntries, subKind)) continue;
			const memberKey = memberKeyFor(subKind, kind);
			if (!isValidIdent(memberKey) || usedMemberKeys.has(memberKey)) continue;
			usedMemberKeys.add(memberKey);
			if (hasOneSurface(sub)) {
				members.push({ key: memberKey, node: sub, factory: sub.rawFactoryName });
			} else if (storageNodeOf(sub) instanceof AbstractAssembledCompound || storageNodeOf(sub) instanceof AssembledList) {
				if (!sub.fromFunctionName) continue;
				const bundleKey = bundleKeyByKind.get(subKind);
				if (bundleKey === undefined) {
					throw new Error(`[ir] no bundle entry for kind '${subKind}' — flat/group emission and bundleEntries disagree`);
				}
				members.push({ key: memberKey, node: sub, factory: bundleKey });
			}
		}
		if (members.length === 0) continue;
		usedGroupNames.add(groupName);
		if (flatKeys.has(groupName)) {
			throw emitShapeFailure({ code: 'supertype-group-key-clash', message: `ir: the supertype group '${groupName}' shares its key with a flat factory` });
		}
		groups.push({ key: groupName, node, members });
	}

	const variantParents: IrVariantParent[] = [];
	for (const { key, node } of flattenedParents) {
		if (!usedGroupNames.has(key)) variantParents.push({ key, node });
	}

	const flat = (entries: readonly IrKeyedNode[], factory: (entry: IrKeyedNode) => string): IrMember[] =>
		entries.filter((entry) => !usedGroupNames.has(entry.key)).map((entry) => ({ key: entry.key, node: entry.node, factory: factory(entry) }));
	const leaves = (admits: (node: AssembledNode) => boolean): IrMember[] => {
		const out: IrMember[] = [];
		for (const [kind, node] of nodeMap.nodes) {
			if (!admits(node) || !hasFlatEntry(kind, node, kindEntries)) continue;
			if (usedGroupNames.has(node.irKey!)) continue;
			out.push({ key: node.irKey!, node, factory: node.rawFactoryName! });
		}
		return out;
	};
	return {
		groups,
		variantParents,
		bundles: flat(bundles, (entry) => entry.exportName),
		keywords: leaves(isBuilderTextLeaf),
		ownText: flat(ownText, (entry) => entry.node.rawFactoryName!),
		patterns: leaves((node) => storageNodeOf(node) instanceof AssembledPattern)
	};
}

export function deriveIrSurface(nodeMap: NodeMap, kindEntries: KindEntries): IrSurface {
	const keyed = irKeyedNodes(nodeMap, kindEntries);
	const bundles = keyed.filter((entry) => !hasOneSurface(entry.node));
	const ownText = keyed.filter((entry) => hasOneSurface(entry.node));
	const flattened = deriveFlattenedVariantParents(nodeMap, kindEntries, bundles);
	const armRoutes = deriveArmRoutes(nodeMap, kindEntries, bundles, flattened);
	const plan = deriveIrPlan(nodeMap, kindEntries, bundles, ownText, flattened);
	const exported = exportedKindsOf(plan);
	return {
		bundles,
		ownText,
		flattened,
		armRoutes,
		formRoutes: deriveFormRoutes(armRoutes, nodeMap),
		plan,
		exported,
		splicedEnvelopes: splicedEnvelopesOf(nodeMap, exported)
	};
}

function exportedKindsOf(plan: IrPlan): ReadonlySet<string> {
	return new Set<string>([
		...plan.groups.map((group) => group.node.kind),
		...plan.variantParents.map((parent) => parent.node.kind),
		...[plan.bundles, plan.keywords, plan.ownText, plan.patterns].flatMap((members) => members.map((member) => member.node.kind))
	]);
}

export interface OwnerRoute {
	readonly parent: AssembledNode;
	readonly name: string;
}
export interface OwnerRoutes {
	readonly all: ReadonlyMap<string, readonly OwnerRoute[]>;
	readonly declared: ReadonlyMap<string, readonly OwnerRoute[]>;
	readonly contained: ReadonlyMap<string, OwnerRoute>;
	readonly grouped: ReadonlyMap<string, OwnerRoute>;
}
export function ownerRoutesOf(nodeMap: NodeMap, flattened: readonly FlattenedVariantParent[], armRoutes: ArmRoutes, plan: IrPlan): OwnerRoutes {
	const containers = containersOf(nodeMap);
	const all = new Map<string, OwnerRoute[]>();
	const declared = new Map<string, OwnerRoute[]>();
	const contained = new Map<string, OwnerRoute[]>();
	const grouped = new Map<string, OwnerRoute[]>();
	const aliased = new Map<string, OwnerRoute[]>();
	const offer = (into: Map<string, OwnerRoute[]>, child: AssembledNode, route: OwnerRoute): void => {
		into.set(child.kind, [...(into.get(child.kind) ?? []), route]);
	};
	const offerArm = (child: AssembledNode, route: OwnerRoute, declares: boolean): void => {
		if (!child.seated) return;
		if (declares) offer(declared, child, route);
		if (isSoleContainer(containers, route.parent.kind, child.kind)) offer(contained, child, route);
	};
	for (const parent of flattened) {
		for (const route of parent.variants.filter((variant) => !isBlankVariantName(variant.name) && variant.unbuildable !== true)) offer(declared, route.child, { parent: parent.node, name: route.name });
	}
	for (const set of armRoutes.byKind.values()) {
		for (const route of hostRoutesOf(set, armRoutes.kindEntries, nodeMap)) {
			if (route.via === 'value') continue;
			const owner = { parent: set.node, name: route.name };
			if (route.via === 'alias') offer(aliased, route.child, owner);
			offerArm(route.child, owner, route.form);
		}
	}
	for (const group of plan.groups) {
		for (const member of group.members) offer(grouped, member.node, { parent: group.node, name: member.key });
	}
	const order = new Map([...nodeMap.nodes.keys()].map((kind, index) => [kind, index]));
	const byDeclaration = (a: OwnerRoute, b: OwnerRoute): number => order.get(a.parent.kind)! - order.get(b.parent.kind)!;
	const sorted = (routes: ReadonlyMap<string, readonly OwnerRoute[]>): ReadonlyMap<string, readonly OwnerRoute[]> =>
		new Map([...routes].map(([kind, list]) => [kind, [...list].sort(byDeclaration)]));
	const sole = soleRoutes(contained);
	for (const [kind, routes] of declared) all.set(kind, [...routes]);
	for (const [kind, route] of sole) all.set(kind, [...(all.get(kind) ?? []), route]);
	for (const [kind, routes] of aliased) all.set(kind, [...(all.get(kind) ?? []), ...routes]);
	for (const [kind, routes] of grouped) all.set(kind, [...(all.get(kind) ?? []), ...routes]);
	return { all: sorted(all), declared: sorted(declared), contained: sole, grouped: soleRoutes(grouped) };
}
function soleRoutes(candidates: ReadonlyMap<string, readonly OwnerRoute[]>): ReadonlyMap<string, OwnerRoute> {
	return new Map([...candidates].flatMap(([kind, routes]) => (routes.length === 1 ? [[kind, routes[0]!] as const] : [])));
}
function isSoleContainer(containers: ReadonlyMap<string, ReadonlySet<string>>, parent: string, child: string): boolean {
	const set = containers.get(child);
	return set?.size === 1 && set.has(parent);
}

export function resolveBuilderPaths(
	grammar: string,
	nodes: Iterable<AssembledNode>,
	owners: OwnerRoutes,
	exported: ReadonlySet<string>
): ReadonlyMap<string, SurfaceFacts> {
	const keyOf = (node: AssembledNode): string | undefined => (exported.has(node.kind) ? node.irKey : undefined);
	const resolved = new Map<string, readonly (readonly string[])[]>();
	const pathsOf = (node: AssembledNode, visiting: readonly string[]): readonly (readonly string[])[] => {
		const known = resolved.get(node.kind);
		if (known !== undefined) return known;
		if (visiting.includes(node.kind)) {
			throw emitShapeFailure({ code: 'owner-route-cycle', message: `ir surface: '${grammar}' has a cycle of owner routes (${[...visiting.slice(visiting.indexOf(node.kind)), node.kind].join(' → ')})` });
		}
		const ownKey = keyOf(node);
		const own = ownKey === undefined ? [] : [[ownKey]];
		const routed = (owners.all.get(node.kind) ?? []).flatMap((route) => pathsOf(route.parent, [...visiting, node.kind]).map((path) => [...path, route.name]));
		const paths = [...own, ...routed];
		resolved.set(node.kind, paths);
		return paths;
	};
	const through = (route: OwnerRoute | undefined): readonly string[] | undefined => {
		if (route === undefined) return undefined;
		const base = primaryOf(route.parent);
		return base === undefined ? undefined : [...base, route.name];
	};
	const primaries = new Map<string, readonly string[] | undefined>();
	const primaryOf = (node: AssembledNode): readonly string[] | undefined => {
		if (primaries.has(node.kind)) return primaries.get(node.kind);
		const declared = (owners.declared.get(node.kind) ?? []).map(through).find((path) => path !== undefined);
		const primary =
			(keyOf(node) === undefined ? undefined : [keyOf(node)!]) ??
			declared ??
			through(owners.contained.get(node.kind)) ??
			(node.seated ? through(owners.grouped.get(node.kind)) : undefined);
		primaries.set(node.kind, primary);
		return primary;
	};
	const facts = new Map<string, SurfaceFacts>();
	for (const node of nodes) {
		const all = pathsOf(node, []);
		const path = primaryOf(node);
		const spelled = new Set(path === undefined ? [] : [path.join('.')]);
		const alternates = all.filter((candidate) => {
			const key = candidate.join('.');
			if (spelled.has(key)) return false;
			spelled.add(key);
			return true;
		});
		facts.set(node.kind, { builderPath: path, builderPathAlternates: alternates.length > 0 ? alternates : undefined });
	}
	return facts;
}
