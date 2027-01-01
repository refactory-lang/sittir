import { asciiJson } from '../../util/generated-source.ts';
import { isBlankVariantName } from '@semmetree/model/variant';
import type { PortableMountCall } from '@semmetree/model/portable-table';
import { emitShapeFailure } from '../../compiler/diagnostics/emit-diagnostics.ts';
import type { NodeMap } from '../../compiler/types.ts';
import type { InnerSideCtx } from '../../compiler/model/trivia.ts';
import { AbstractAssembledCompound, AssembledEnum, AssembledList, AssembledSupertype, delimiterPreferenceOf, isAuthoredCompound, isKindIdStored, isNodeRef, isRequired, slotFilledWhenOmitted, storageKindOfRef, storageNodeOf, type AssembledNode, type AssembledNonterminal } from '../../compiler/model/node-map.ts';
import { pascalCase } from '../../compiler/model/casing.ts';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';
import { arrayTypeOf, isOneOf, keyTest, coercerShadow, slotMinimum, leadingOptionsOf, declaredOverload, functionTypeOf, functionTypeText, plainParams, refusingParam, seatDeclaration, withTrailingParam, type LeadingOptions, type LooseRefusal, type Parameter, type RefusingParams } from '../shared.ts';
import { quoteKey } from '../../util/identifier-shape.ts';
import { classifyFactoryShape, ownTextLeaf, registeredSlots, resolveDirectFactorySlot } from '../../compiler/model/shared.ts';
import { looseRefusal, numericSeatRefusal } from '../interior.ts';
import { builderArityOf, foldBuiltType, foldItemsBuiltType, foldSlotsOf, heldArgumentsType, leadingOptionsSplit, omitRegistered, rowTuple, valueKindEntry, valueKindIdExpr, valueStorageExpr, type ArgumentRow, type BuiltTypeSurface, type FoldInput } from '../factories.ts';
import { coOptionalBranchOfNode, formArgumentsOf, listSpreadTarget, type FormArguments } from '../../compiler/model/factories.ts';
import { defaultFormOf, pinnedPropertiesOf, type BuilderForm, type SlotPin } from '../../compiler/model/refine-forms.ts';
import { kindDiscriminantExpr, kindDiscriminantType, kindIdRef } from '../kind-discriminant.ts';
import type { TypeExpression } from '../inputs/type-expression.ts';
import type { ValueExpression } from '../inputs/value-expression.ts';
import { genericType, printTypeExpression, replaceTypeIdentifiers, typeIdentifier, typeofType, verbatimType } from '../type-expression.ts';
import { referencedValueNames, callValue, dottedValue, kindTestValue, memberValue, nameValue, objectValue, printValueExpression, valueOfKindType, verbatimValue } from '../value-expression.ts';
import {
	armConfigKeys,
	claimantOf,
	mountCallOf,
	configKeysOf,
	tokenFormOf,
	type FlattenKey,
	type FlattenSeat,
	type FlattenedSeat,
	type SubFactory
} from '../../compiler/model/sub-factories.ts';
import { localRef, LOOSE_PARAM, memberAt, moduleRef, refsOf, routesType, keyedRef, withMembers, type BuilderSurface, type Member, type Ref } from './module.ts';
import { bundleKeyedNodes, flattenedVariantParents, hasOneSurface, isHoistedCompound, isNamespaceArm, otherFormsOf } from '../../compiler/model/ir-surface.ts';
import { compareOrdinal } from '../../util/ordinal.ts';
import { namePartsAt } from '../../compiler/model/name-text.ts';
import { resolveFieldStorageInfo } from '../../compiler/model/field-storage.ts';
import { emittedArmPath, nestingArmOf, type CoerceEmitted, type ForwardedSeats, type PolymorphWireSet, type PolymorphWires } from '../../compiler/model/polymorphs.ts';

interface FlavorRefs<R = Ref> {
	readonly strict: R;
	readonly coerce?: R;
	readonly set?: string;
}

export function builderKeyOf(node: AssembledNode): string {
	return node.rawFactoryName!;
}

export function keyedRefOf(node: AssembledNode): Ref {
	return keyedRef(builderKeyOf(node));
}

function rawRef(node: AssembledNode): Ref {
	return moduleRef('F', node.rawFactoryName!);
}

export function leafRefOf(node: AssembledNode, nodeMap: NodeMap): Ref {
	return namePartsAt(node, nodeMap) === undefined ? rawRef(node) : keyedRefOf(node);
}

function seatedKeyOf(parentKey: string): string {
	return `${parentKey}$seated`;
}

function parentRefs(node: AssembledNode, coerceEmitted: CoerceEmitted): FlavorRefs {
	return { strict: rawRef(node), coerce: coerceEmitted(node) ? keyedRefOf(node) : undefined };
}

function seatParentRefs(node: AssembledNode, coerceEmitted: CoerceEmitted): FlavorRefs {
	return { strict: rawRef(node), coerce: coerceEmitted(node) ? moduleRef('C', node.fromFunctionName!) : undefined };
}

function entryRefs(entry: Ref, set: string): FlavorRefs {
	return { strict: entry, coerce: entry, set };
}

interface PathRefs {
	readonly refAt: (name: string, path: readonly string[]) => Ref;
}

function childRefs(sub: SubFactory, wires: PolymorphWires, seated: (kind: string) => boolean, paths: PathRefs): FlavorRefs | undefined {
	if (sub.arm.via !== 'node') return undefined;
	const { child, path } = sub.arm;
	const childKey = wires.keyByKind.get(child.kind);
	if (path.length > 0) {
		if (childKey === undefined) return undefined;
		const spelled = emittedArmPath(child.kind, path, wires);
		const target = variantChildAt(child.kind, spelled, wires);
		return target !== undefined && hasOneSurface(target)
			? builderRefs(target, wires)
			: entryRefs(paths.refAt(childKey, spelled), child.kind);
	}
	return callableRefs(child, wires, seated);
}

function callableRefs(child: AssembledNode, wires: PolymorphWires, seated: (kind: string) => boolean): FlavorRefs {
	const childKey = wires.keyByKind.get(child.kind);
	if (childKey !== undefined && (storageNodeOf(child) instanceof AssembledSupertype || seated(child.kind))) return entryRefs(localRef(childKey), child.kind);
	return builderRefs(child, wires);
}

function builderRefs(node: AssembledNode, { coerceEmitted, nodeMap }: PolymorphWires): { strict: Ref; coerce: Ref } {
	const strict = rawRef(node);
	return { strict, coerce: coerceEmitted(node) && ownTextLeaf(node) === undefined ? keyedRefOf(node) : leafRefOf(node, nodeMap) };
}

function armTargetAt(start: AssembledNode, path: readonly string[], wires: PolymorphWires): AssembledNode | undefined {
	let at: AssembledNode | undefined = start;
	for (const step of path) {
		const sub: SubFactory | undefined = wires.byKind.get(at.kind)?.subs.find((candidate) => candidate.name === step);
		at =
			sub !== undefined && sub.arm.via === 'node'
				? armTargetAt(sub.arm.child, sub.arm.path, wires)
				: variantChildAt(at.kind, [step], wires);
		if (at === undefined) return undefined;
	}
	return at;
}

function isConstantLeafArm(sub: SubFactory, wires: PolymorphWires): boolean {
	if (sub.arm.via !== 'node' || sub.arm.path.length === 0) return false;
	const target = armTargetAt(sub.arm.child, sub.arm.path, wires);
	return target !== undefined && isKindIdStored(target) && !(storageNodeOf(target) instanceof AssembledEnum);
}

function isNestedNamespaceArm(sub: SubFactory, wires: PolymorphWires): boolean {
	if (sub.arm.via !== 'node' || sub.arm.path.length === 0) return false;
	const target = armTargetAt(sub.arm.child, sub.arm.path, wires);
	const targetStorage = target === undefined ? undefined : storageNodeOf(target);
	return targetStorage instanceof AssembledSupertype && targetStorage.defaultVariantSubtype === undefined && wires.flattened.has(targetStorage.kind);
}

function variantChildAt(kind: string, path: readonly string[], wires: PolymorphWires): AssembledNode | undefined {
	let at = kind;
	let node: AssembledNode | undefined;
	for (const step of path) {
		node =
			wires.flattened.get(at)?.variants.find((route) => route.name === step)?.child ??
			wires.byKind.get(at)?.aliases.find((alias) => alias.name === step)?.child;
		if (node === undefined) return undefined;
		at = node.kind;
	}
	return node;
}

interface VariantRoute {
	readonly kind: string;
	readonly set?: string;
	readonly value: Ref;
	readonly callable: Ref;
}

function seatCount(set: PolymorphWireSet): number {
	return (set.flattens ?? []).length + (set.elements ?? []).length + (set.tuples ?? []).length + (set.forwarded?.elements ?? []).length + (set.branched === true ? 1 : 0) + (set.defaultSlot === undefined ? 0 : 1);
}

interface OverlayChunk {
	readonly kind: string;
	readonly name: string;
	readonly combinators: readonly string[];
	readonly decls: readonly Decl[];
	readonly entry: Decl;
	readonly seated: Readonly<Record<BuilderSurface, readonly string[]>>;
	readonly seatedRefs: Readonly<Record<BuilderSurface, readonly string[]>>;
	readonly uses: ReadonlySet<string>;
}

export function inDependencyOrder<C extends { readonly kind: string; readonly uses: ReadonlySet<string> }>(chunks: readonly C[]): C[] {
	const provided = new Set(chunks.map((chunk) => chunk.kind));
	const placed = new Set<string>();
	const pending = [...chunks];
	const ordered: C[] = [];
	while (pending.length > 0) {
		const ready = pending.findIndex((chunk) => [...chunk.uses].every((kind) => kind === chunk.kind || !provided.has(kind) || placed.has(kind)));
		if (ready === -1) {
			const waiting = pending.map((chunk) => chunk.kind);
			throw emitShapeFailure({
				code: 'overlay-dependency-cycle',
				ownerKind: waiting[0]!,
				message: `the build overlay has no order: each of '${waiting.join("', '")}' reads the wiring of another of them before it is declared`,
				details: { kinds: waiting }
			});
		}
		const [next] = pending.splice(ready, 1);
		placed.add(next!.kind);
		ordered.push(next!);
	}
	return ordered;
}

function seatBearing(wires: PolymorphWires, kind: string, parentKind: string): boolean {
	const set = wires.byKind.get(kind);
	if (set === undefined) return false;
	if (seatCount(set) === 0) return false;
	const at = wires.order.indexOf(kind);
	return at !== -1 && at < wires.order.indexOf(parentKind);
}

export interface Decl {
	readonly name: string;
	readonly type: TypeExpression;
	readonly value: ValueExpression;
	readonly refs: readonly string[];
}

interface ChunkOut {
	readonly combinators: string[];
	readonly decls: Decl[];
	readonly seated: Record<BuilderSurface, string[]>;
	readonly seatedRefs: Record<BuilderSurface, string[]>;
}

interface ArmEntry {
	readonly sub: SubFactory;
	readonly ref?: Ref;
	readonly children: Map<string, ArmEntry>;
}

function declare(out: ChunkOut, name: string, type: TypeExpression, value: ValueExpression, refs: readonly string[]): Ref {
	out.decls.push({ name, type, value, refs });
	return localRef(name);
}

function armRef(emission: SubEmission, out: ChunkOut): Ref {
	return declare(out, emission.name, emission.type, emission.apply, emission.refs);
}

function renderArm(key: string, entry: ArmEntry): Member {
	return { key, ref: withMembers(entry.ref, true, [...entry.children].map(([childKey, child]) => renderArm(childKey, child))) };
}

function walkArms(entries: ReadonlyMap<string, ArmEntry>): ArmEntry[] {
	const out: ArmEntry[] = [];
	for (const entry of entries.values()) {
		out.push(entry, ...walkArms(entry.children));
	}
	return out;
}

function composeAcrossSlots(
	wireSet: PolymorphWireSet,
	wires: PolymorphWires,
	nodeMap: NodeMap,
	seated: FlavorRefs | undefined,
	armEntries: Map<string, ArmEntry>,
	out: ChunkOut,
	chainsByArm: Map<string, string[]>,
	uses: Set<string>,
	paths: PathRefs
): void {
	const wireSetStorage = storageNodeOf(wireSet.node);
	const slots = wireSetStorage instanceof AbstractAssembledCompound ? wireSetStorage.slots : [];
	const indexOf = (sub: SubFactory): number => slots.indexOf(sub.slot);
	const bySlot = new Set(wireSet.subs.map(indexOf));
	if (bySlot.size < 2) return;
	for (const host of walkArms(armEntries)) {
		const outer = host.sub;
		const applied = emitSub(wireSet.node, wireSet.parentKey, outer, wires, nodeMap, paths, [outer.name], seated);
		if (applied === undefined || !applied.coercible) continue;
		const appliedName = `${methodName(wireSet.parentKey, outer.name)}$applied`;
		const appliedRef = localRef(appliedName);
		let named = false;
		for (const inner of wireSet.subs) {
			if (indexOf(inner) <= indexOf(outer)) continue;
			const chained = emitSub(
				wireSet.node,
				wireSet.parentKey,
				inner,
				wires,
				nodeMap,
				paths,
				[outer.name, inner.name],
				{ strict: appliedRef, coerce: appliedRef },
				`${outer.name}${inner.name}`
			);
			if (chained === undefined || !chained.coercible) continue;
			if (host.children.has(inner.name)) continue;
			if (!named) {
				if (applied.set !== undefined) uses.add(applied.set);
				declare(out, appliedName, applied.type, applied.apply, applied.refs);
				named = true;
			}
			out.combinators.push(...chained.method);
			if (chained.set !== undefined) uses.add(chained.set);
			chainsByArm.set(outer.name, [...(chainsByArm.get(outer.name) ?? []), inner.name]);
			host.children.set(inner.name, { sub: inner, ref: armRef(chained, out), children: new Map() });
		}
	}
}

interface SeatedParent {
	readonly refs: FlavorRefs;
	readonly callable: Ref;
}

function composeSeats(
	seats: readonly SeatEmission[],
	wireSet: PolymorphWireSet,
	wires: PolymorphWires,
	ctx: InnerSideCtx,
	out: ChunkOut
): SeatedParent | undefined {
	if (seats.length === 0 && wireSet.defaultSlot === undefined) return undefined;
	const p = seatParentRefs(wireSet.node, wires.coerceEmitted);
	let strictExpr: ValueExpression = p.strict.value;
	let coerceExpr: ValueExpression | undefined = p.coerce?.value;
	for (const seat of seats) {
		out.combinators.push(...seat.method);
		strictExpr = seat.apply(strictExpr, seat.child.strict);
		coerceExpr =
			coerceExpr !== undefined && seat.child.coerce !== undefined ? seat.apply(coerceExpr, seat.child.coerce) : undefined;
	}
	const bare = bareFormOf(wireSet, wires);
	if (bare !== undefined) {
		out.combinators.push(...bare.method);
		strictExpr = bare.apply(strictExpr, 'strict');
		coerceExpr = coerceExpr === undefined ? undefined : bare.apply(coerceExpr, 'coerce');
	}
	if (coerceExpr === undefined || p.coerce === undefined) {
		throw emitShapeFailure({
			code: 'seated-builder-without-loose-form',
			ownerKind: wireSet.node.kind,
			message: `${wireSet.node.kind}: its seated builder has no loose form (a seat's group has no coercer), so the default engine's table has no builder for it`
		});
	}
	const name = seatedKeyOf(wireSet.parentKey);
	const seated = seatedDeclarationOf(wireSet.node, name, ctx, wires.kindEntries);
	out.seated.strict.push(seated('strict', `T.${wireSet.node.typeName}.BuildArgs`, returnTypeText(p.strict.type), printValueExpression(strictExpr)));
	out.seated.loose.push(seated('loose', `T.${wireSet.node.typeName}.LooseArgs`, returnTypeText(p.coerce.type), printValueExpression(coerceExpr)));
	out.seatedRefs.strict.push(...refsOf(p.strict.refs, ...seats.map((seat) => seat.seatedChildRefs)));
	out.seatedRefs.loose.push(...refsOf(p.coerce.refs, ...seats.map((seat) => seat.seatedChildRefs)));
	const ref = keyedRef(name);
	return { refs: { strict: ref, coerce: ref }, callable: ref };
}

function seatedDeclarationOf(
	node: AssembledNode,
	name: string,
	ctx: InnerSideCtx,
	kindEntries: readonly KindEnumEntry[]
): (surface: 'strict' | 'loose', argsType: string, returnType: string, expr: string) => string {
	const { nodeMap } = ctx;
	const branch = coOptionalBranchOfNode(node);
	const shadow = coercerShadow(node, nodeMap, kindEntries, false);
	const seatWords = (surface: 'strict' | 'loose'): { readonly words?: TypeExpression } => (surface === 'loose' && shadow !== undefined ? { words: shadow } : {});
	const items = foldItemsNodeOf(node, nodeMap, kindEntries);
	return (surface, argsType, returnType, expr) => {
		const row = refusingParam('args', argsType, { rest: true, loose: looseRefusal(nodeMap), numeric: numericSeatRefusal(node, nodeMap, surface), ...seatWords(surface) });
		const built = items === undefined ? undefined : foldItemsBuiltType(node, items, surface === 'loose', nodeMap, kindEntries);
		const type = built === undefined ? functionTypeOf(row, returnType, branch === undefined ? undefined : branch.needed.map((name) => asciiJson(name)).join(' | ')) : declaredOverload(row, built).map(functionTypeText).join(' & ');
		return seatDeclaration(ctx, node.kind, name, type, expr);
	};
}

function foldItemsNodeOf(node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): AssembledNode | undefined {
	if (coOptionalBranchOfNode(node) !== undefined || foldSlotsOf(node, nodeMap).length === 0) return undefined;
	if (storageNodeOf(node) instanceof AssembledList || classifyFactoryShape(node, nodeMap) === 'spread') return node;
	const target = isAuthoredCompound(node) ? listSpreadTarget(node, nodeMap, kindEntries) : null;
	return target === null ? undefined : nodeMap.nodes.get(target);
}

function composeBranch(wireSet: PolymorphWireSet, wires: PolymorphWires, ctx: InnerSideCtx, out: ChunkOut): SeatedParent {
	const p = seatParentRefs(wireSet.node, wires.coerceEmitted);
	if (p.coerce === undefined) {
		throw emitShapeFailure({
			code: 'seated-builder-without-loose-form',
			ownerKind: wireSet.node.kind,
			message: `${wireSet.node.kind}: its branched builder has no loose form, so the default engine's table has no builder for it`
		});
	}
	const name = seatedKeyOf(wireSet.parentKey);
	const m = methodName(wireSet.parentKey, 'branch');
	out.combinators.push(
		`export const ${m} = <PF extends (...args: never[]) => unknown, R = ReturnType<PF>>(parent: PF) =>`,
		...forwardingArrow('parent', ['	(...args: readonly unknown[]): R => _s<R>(parent)(...args);'])
	);
	const branched = seatedDeclarationOf(wireSet.node, name, ctx, wires.kindEntries);
	out.seated.strict.push(branched('strict', `T.${wireSet.node.typeName}.BuildArgs`, returnTypeText(p.strict.type), printValueExpression(combinatorCall(m, p.strict.value))));
	out.seated.loose.push(branched('loose', `T.${wireSet.node.typeName}.LooseArgs`, returnTypeText(p.coerce.type), printValueExpression(combinatorCall(m, p.coerce.value))));
	out.seatedRefs.strict.push(...p.strict.refs);
	out.seatedRefs.loose.push(...p.coerce.refs);
	const ref = keyedRef(name);
	return { refs: { strict: ref, coerce: ref }, callable: ref };
}

function seatsOf(wireSet: PolymorphWireSet, wires: PolymorphWires): SeatEmission[] {
	return [
		...(wireSet.flattens ?? []).map((e) => seatEmission(wireSet.node, wireSet.parentKey, e, 'flatten', wires, wires.nodeMap)),
		...(wireSet.elements ?? []).map((e) => seatEmission(wireSet.node, wireSet.parentKey, e, 'elements', wires, wires.nodeMap)),
		...(wireSet.tuples ?? []).map((e) => seatEmission(wireSet.node, wireSet.parentKey, e, 'tuple', wires, wires.nodeMap)),
		...(wireSet.forwarded?.elements ?? []).map((e) =>
			seatEmission(wireSet.node, wireSet.parentKey, e, 'elements', wires, wires.nodeMap, wireSet.forwarded!.target)
		)
	];
}

interface BareForm {
	readonly method: readonly string[];
	readonly apply: (parentExpr: ValueExpression, surface: 'strict' | 'coerce') => ValueExpression;
	readonly rowOf: (whole: string, config: string, surface: ArgumentRow) => string;
	readonly set?: string;
}

function bareFormOf(wireSet: PolymorphWireSet, wires: PolymorphWires): BareForm | undefined {
	const { node, defaultSlot } = wireSet;
	if (defaultSlot === undefined) return undefined;
	const { nodeMap } = wires;
	const read = readFormOf(node, { pins: [], residual: [defaultSlot] }, pinnedPropertiesOf(defaultFormOf(node, nodeMap)!), wires);
	const { given } = read;
	if (given.shape === 'config') return undefined;
	const name = methodName(wireSet.parentKey, '$default');
	const target = given.shape === 'forwarded' ? given.target : undefined;
	const child = target === undefined ? undefined : seatChildRefs(target, node, wires);
	return {
		method: formMethod(routeParentOf(node, wires), name, read, true, PARENT_RETURN),
		apply: (parentExpr, surface) => combinatorCall(name, parentExpr, ...formMount(node, read, child?.[surface], wires)),
		rowOf: (whole, config, surface) => formRowOf(node, read, config, whole, surface, wires),
		...(child?.set === undefined ? {} : { set: child.set })
	};
}

function seatChildRefs(child: AssembledNode, parent: AssembledNode, wires: PolymorphWires): FlavorRefs<ValueExpression> {
	if (wires.keyByKind.has(child.kind) && seatBearing(wires, child.kind, parent.kind)) {
		const seated = nameValue(seatedKeyOf(wires.byKind.get(child.kind)!.parentKey));
		return { strict: seated, coerce: seated, set: child.kind };
	}
	return { strict: dottedValue('F', child.rawFactoryName!), coerce: wires.coerceEmitted(child) ? dottedValue('C', child.fromFunctionName!) : undefined };
}

export function seatedRowsOf(
	node: AssembledNode,
	wires: PolymorphWires,
	surface: BuiltTypeSurface
): { readonly buildArgs: string; readonly looseArgs: string } | undefined {
	const wireSet = wires.byKind.get(node.kind);
	const { row } = surface;
	if (wireSet === undefined || row === undefined) return undefined;
	const seats = seatsOf(wireSet, wires);
	const bare = bareFormOf(wireSet, wires);
	if ((seats.length === 0 && bare === undefined) || seats.some((seat) => seat.typeFor === undefined)) return undefined;
	const seatedType = (base: string, surface: 'strict' | 'loose'): string =>
		gatedListsOf(wireSet, wires).reduce(
			(type, gated) =>
				`GatedList<${type}, '${gated.facet}', ${gated.opens[surface].map((text) => asciiJson(text)).join(' | ')}, '${gated.list}', ${gated.opened.join(' | ')}>`,
			seats.reduce(
				(type, seat) =>
					seat.typeFor!(
						type,
						`T.${seat.groupTypeName}.${surface === 'strict' ? 'BuildArgs' : 'LooseArgs'}`,
						`T.${seat.groupTypeName}.${surface === 'strict' ? 'Config' : 'LooseConfig'}`,
						surface
					),
				base
			)
		);
	if (bare !== undefined) {
		const config = omitRegistered(`ConfigOf<T.${node.typeName}>`, storageNodeOf(node) as AbstractAssembledCompound);
		return {
			buildArgs: bare.rowOf(seatedType(config, 'strict'), config, 'BuildArgs'),
			looseArgs: bare.rowOf(seatedType(row.looseType, 'loose'), `T.${node.typeName}.LooseConfig`, 'LooseArgs')
		};
	}
	return {
		buildArgs: rowTuple(row, 'strict', seatedType(row.strictType, 'strict')),
		looseArgs: seatsCoercible(wireSet, seats, wires)
			? rowTuple(row, 'loose', seatedType(row.looseType, 'loose'))
			: surface.looseArgs
	};
}

interface GatedListSeat {
	readonly facet: string;
	readonly list: string;
	readonly opens: { readonly strict: readonly string[]; readonly loose: readonly string[] };
	readonly opened: readonly string[];
}

function gatedListsOf(wireSet: PolymorphWireSet, wires: PolymorphWires): readonly GatedListSeat[] {
	const node = wireSet.node;
	const storage = storageNodeOf(node);
	const freeText = storage instanceof AbstractAssembledCompound ? storage.freeText : undefined;
	const gate = freeText?.gate;
	if (freeText === undefined || gate === undefined) return [];
	const seat = (wireSet.flattens ?? []).find((candidate) => candidate.group.kind === gate.token);
	const facet = seat === undefined ? undefined : (flattenedKeysOf(seat).find(({ field }) => field === gate.facet)?.key ?? (seat.directKey === gate.facet ? gate.facet : undefined));
	if (facet === undefined) return [];
	return storage.slots.flatMap((slot) => {
		const held = freeText.opened.filter((kind) => slot.values.some((value) => isNodeRef(value) && value.node !== undefined && storageKindOfRef(value.node) === kind));
		return held.length === 0
			? []
			: [{ facet, list: slot.propertyName, opens: { strict: gate.members, loose: gate.spellings }, opened: held.map((kind) => kindDiscriminantExpr(kind, wires.nodeMap, wires.kindEntries)) }];
	});
}

function seatsCoercible(wireSet: PolymorphWireSet, seats: readonly SeatEmission[], wires: PolymorphWires): boolean {
	return parentRefs(wireSet.node, wires.coerceEmitted).coerce !== undefined && seats.every((seat) => seat.child.coerce !== undefined);
}

function childChains(sub: SubFactory, chainedByKind: ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>): readonly string[] {
	if (sub.arm.via !== 'node' || sub.arm.path.length === 0) return [];
	return chainedByKind.get(sub.arm.child.kind)?.get(sub.arm.path[sub.arm.path.length - 1]!) ?? [];
}

function methodName(parentKey: string, subName: string): string {
	return `${parentKey}$${subName.replace(/[^A-Za-z0-9_$]/g, '_')}`;
}

const PF = 'PF extends (config: never) => unknown';
const PFV = 'PF extends (value: never) => unknown';
const CF = 'CF extends (...args: never[]) => unknown';
const CALL_C = '_c(child)';
const CALL_PO = (arg: string): string => `_fwd<ReturnType<PF>>(parent, ${arg}, options)`;
const OPTS = 'options?: unknown';
export const ERASED_HELPERS = [
	'// Erased applications, centralized: TS cannot infer a Cfg type parameter',
	'// constrained by another inference variable in a contravariant position,',
	'// so the pair below carries the one sanctioned dsl-bridging double cast;',
	'// every wire method routes through these two sites.',
	'const _p = <R,>(f: unknown) => f as (arg: unknown) => R;',
	'const _c = (f: unknown) => f as (...a: readonly unknown[]) => unknown;',
	'const _s = <R,>(f: unknown) => f as (...a: readonly unknown[]) => R;',
	"// A kind's Config is a declared interface, and those are not assignable",
	'// to an index signature, so reading or spreading one generically needs',
	'// an erasure. It lives here, once, rather than at every method that',
	'// merges or partitions a config.',
	'const _o = (config: unknown) => config as Record<string, unknown>;',
	'const _m = (config: unknown, extra: Record<string, unknown>): Record<string, unknown> =>',
	'\t({ ..._o(config), ...extra });',
	'const _built = (v: unknown): boolean => typeof v === \'object\' && v !== null && \'$type\' in v;',
	'// A seat forwards the parent\'s trailing options only when given: a',
	'// bare-text call must keep its one-argument arity.',
	'const _fwd = <R,>(f: unknown, arg: unknown, options: unknown): R =>',
	'\t(options === undefined ? _s<R>(f)(arg) : _s<R>(f)(arg, options));',
	''
];

interface RouteParent {
	readonly kind: string;
	readonly options: 0 | 1;
	readonly optional: boolean;
}

function routeParentOf(parent: AssembledNode, wires: PolymorphWires): RouteParent {
	const { nodeMap, kindEntries } = wires;
	return { kind: parent.kind, options: builderArityOf(parent, nodeMap, kindEntries) === 1 ? 0 : 1, optional: storageNodeOf(parent).argumentOptional(nodeMap) };
}

function wrappedArrow(helper: string, given: string, arrow: readonly [string, ...string[]]): string[] {
	const lines: string[] = [...arrow];
	const lead = /^\t(?:return )?/.exec(arrow[0])![0];
	lines[0] = `${lead}${helper}(${arrow[0].slice(lead.length)}`;
	lines[lines.length - 1] = `${lines.at(-1)!.slice(0, -1)}, ${given});`;
	return lines;
}

const countedArrow = ({ options }: RouteParent, required: number, arrow: readonly [string, ...string[]]): string[] => wrappedArrow('counted', `${required + options}`, arrow);

const forwardingArrow = (target: string, arrow: readonly [string, ...string[]]): string[] => wrappedArrow('countedLike', target, arrow);

const optionsOf = (parentRef: string): Parameter => ({ label: 'options', optional: true, type: `OptionsArg<${parentRef}>` });

const refusingConfig = (type: string, parentRef: string, loose: LooseRefusal, optional = false): RefusingParams =>
	withTrailingParam(refusingParam('config', type, { optional, loose }), optionsOf(parentRef));

interface MethodReturn {
	readonly generic: string;
	readonly type: string;
}

const PARENT_RETURN: MethodReturn = { generic: '', type: 'ReturnType<PF>' };
const DECLARED_RETURN: MethodReturn = { generic: ', R = ReturnType<PF>', type: 'R' };

interface WireShape {
	readonly method: readonly string[];
	readonly paramFor: (parentRef: string, childRef: string | undefined) => RefusingParams;
}

function spreadValueShape(m: string, k: string, leading: LeadingOptions, loose: LooseRefusal, { generic, type }: MethodReturn): WireShape {
	const kept = leading.keys.filter((key) => key !== k);
	const head = `export const ${m} = <${PFS}${generic}>(parent: PF, value: unknown) =>`;
	return {
		method:
			kept.length === 0
				? [head, `	(...children: readonly unknown[]): ${type} => _s<${type}>(parent)({ ${k}: value }, ...children);`]
				: [
						head,
						`	(...args: readonly unknown[]): ${type} => {`,
						...leadingOptionsSplit({ type: 'Record<string, unknown>', keys: kept }, 'children', 'readonly unknown[]').map((line) => `\t${line}`),
						`		return _s<${type}>(parent)(_m(options, { ${k}: value }), ...children);`,
						'	};'
					],
		paramFor: (p) => refusingParam('args', `OmitLeadingOption<ArgsOf<${p}>, '${k}'>`, { rest: true, loose })
	};
}

function childShadow(sub: SubFactory, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TypeExpression | undefined {
	return sub.arm.via === 'node' ? coercerShadow(sub.arm.child, nodeMap, kindEntries, false) : undefined;
}

function shape(
	sub: SubFactory,
	k: string,
	positional: boolean,
	leading: LeadingOptions | undefined,
	mergeKeys: readonly string[] | undefined,
	m: string,
	call: PortableMountCall,
	loose: LooseRefusal,
	words: TypeExpression | undefined,
	returned: MethodReturn,
	owner: RouteParent
): WireShape {
	const { generic, type } = returned;
	const registered = sub.slot.registeredOption !== undefined;
	if (sub.arm.via === 'value') {
		if (leading !== undefined) return spreadValueShape(m, k, leading, loose, returned);
		if (call === 'none') {
			return {
				method: positional
					? [
							`export const ${m} = <${PFV}${generic}>(parent: PF, value: ArgsOf<PF>[0]) =>`,
							...countedArrow(owner, 0, [`	(options?: OptionsArg<PF>): ${type} => _s<${type}>(parent)(value as never, options as never);`])
						]
					: registered
						? [
								`export const ${m} = <${PF}${generic}>(parent: PF, value: unknown) =>`,
								...countedArrow(owner, 0, [`	(options?: OptionsArg<PF>): ${type} => _s<${type}>(parent)(undefined as never, _m(options, { ${k}: value }) as never);`])
							]
						: [
								`export const ${m} = <${PF}${generic}>(parent: PF, value: unknown) =>`,
								...countedArrow(owner, 0, [`	(options?: OptionsArg<PF>): ${type} => _s<${type}>(parent)({ ${k}: value } as never, options as never);`])
							],
				paramFor: (p) => plainParams([optionsOf(p)])
			};
		}
		if (positional) {
			return {
				method: [
					`export const ${m} = <${PFV}${generic}>(parent: PF, value: unknown) =>`,
					...countedArrow(owner, 1, [`	(arg${owner.optional ? '?' : ''}: ArgsOf<PF>[0], options?: OptionsArg<PF>): ${type} => _s<${type}>(parent)(arg as never, _m(options, { ${k}: value }) as never);`])
				],
				paramFor: (p) => withTrailingParam(refusingParam('arg', `ArgsOf<${p}>[0]`, { optional: owner.optional, loose }), optionsOf(p))
			};
		}
		throw new Error(`[polymorphs] '${m}' presets a slot beside others, which emitForm writes`);
	}
	if (call === 'child') {
		return {
			method: positional
				? [
						`export const ${m} = <${PFV}, ${CF}${generic}>(parent: PF, child: CF) =>`,
						...forwardingArrow('child', [`	(...args: ArgsOf<CF>): ${type} => _p<${type}>(parent)(${CALL_C}(...args));`])
					]
				: [
						`export const ${m} = <${PF}, ${CF}${generic}>(parent: PF, child: CF) =>`,
						...forwardingArrow('child', [`	(...args: ArgsOf<CF>): ${type} => _p<${type}>(parent)({ ${k}: ${CALL_C}(...args) });`])
					],
			paramFor: (_p, c) => refusingParam('args', `ArgsOf<${c}>`, { rest: true, loose, ...(words === undefined ? {} : { words }) })
		};
	}
	if (call === 'merge' && mergeKeys !== undefined) {
		const merged = (p: string, c: string | undefined) => `OmitEach<ArgsOf<${p}>[0], '${k}'> & ConfigObject<ArgsOf<${c}>[0]>`;
		if (mergeKeys.length === 0) {
			return {
				method: [
					`export const ${m} = <${PF}, ${CF}${generic}>(parent: PF, child: CF) =>`,
					...countedArrow(owner, 1, [
						`	(config: ${merged('PF', 'CF')}, options?: OptionsArg<PF>): ${type} =>`,
						`		_s<${type}>(parent)(_m(config, { ${k}: ${CALL_C}({}) }) as never, options as never);`
					])
				],
				paramFor: (p, c) => refusingConfig(merged(p, c), p, loose)
			};
		}
		const keyTests = isOneOf('key', mergeKeys.map((key) => asciiJson(key)));
		return {
			method: [
				`export const ${m} = <${PF}, ${CF}${generic}>(parent: PF, child: CF) =>`,
				...countedArrow(owner, 1, [
				`	(config: ${merged('PF', 'CF')}, options?: OptionsArg<PF>): ${type} => {`,
				`		const rest: Record<string, unknown> = {};`,
				`		const inner: Record<string, unknown> = {};`,
				`		for (const [key, value] of Object.entries(_o(config))) {`,
				`			if (${keyTests}) inner[key] = value;`,
				`			else rest[key] = value;`,
				`		}`,
				`		return _s<${type}>(parent)({ ...rest, ${k}: ${CALL_C}(inner) } as never, options as never);`,
				`	};`
				])
			],
			paramFor: (p, c) => refusingConfig(merged(p, c), p, loose)
		};
	}
	if (call === 'holder') {
		const config = sub.residual.some(isRequired) ? 'config' : 'config?';
		return {
			method: [
				`export const ${m} = <${PF}, ${CF}${generic}>(parent: PF, child: CF) =>`,
				...countedArrow(owner, 1, [`	(${config}: OmitEach<ArgsOf<PF>[0], '${k}'>, options?: OptionsArg<PF>): ${type} => _s<${type}>(parent)({ ...config, ${k}: ${CALL_C}() } as never, options as never);`])
			],
			paramFor: (p) => refusingConfig(`OmitEach<ConfigObject<ArgsOf<${p}>[0]>, '${k}'>`, p, loose, config === 'config?')
		};
	}
	if (call === 'keyed') {
		return {
			method: [
				`export const ${m} = <${PF}, ${CF}${generic}>(parent: PF, child: CF) =>`,
				...countedArrow(owner, 1, [
				`	(config: OmitEach<ArgsOf<PF>[0], '${k}'> & { ${k}: ArgsOf<CF>[0] }, options?: OptionsArg<PF>): ${type} => {`,
				`		const { ${k}: seated, ...rest } = config;`,
				`		return _s<${type}>(parent)({ ...rest, ${k}: ${CALL_C}(seated) } as never, options as never);`,
				`	};`
				])
			],
			paramFor: (p, c) => refusingConfig(`OmitEach<ArgsOf<${p}>[0], '${k}'> & { ${k}: ArgsOf<${c}>[0] }`, p, loose)
		};
	}
	return {
		method: [
			`export const ${m} = <${PF}, ${CF}${generic}>(parent: PF, child: CF) =>`,
			...countedArrow(owner, 1, [
			`	(config: OmitEach<ArgsOf<PF>[0], '${k}'> & { ${k}: ArgsOf<CF> }, options?: OptionsArg<PF>): ${type} => {`,
			`		const { ${k}: seated, ...rest } = config;`,
			`		return _s<${type}>(parent)({ ...rest, ${k}: ${CALL_C}(...seated) } as never, options as never);`,
			`	};`
			])
		],
		paramFor: (p, c) => refusingConfig(`OmitEach<ArgsOf<${p}>[0], '${k}'> & { ${k}: ArgsOf<${c}> }`, p, loose)
	};
}

interface SeatShape {
	readonly method: readonly string[];
	readonly typeFor?: (parentParamType: string, childArgsType: string, childConfigType: string, surface: 'strict' | 'loose') => string;
	readonly spread?: true;
}

function renamedField(keys: readonly FlattenKey[]): string {
	return `${keys.filter(({ key, field }) => key !== field).map(({ key, field }) => `key === ${asciiJson(key)} ? ${asciiJson(field)} : `).join('')}key`;
}

function flattenShape(
	owner: RouteParent,
	k: string,
	keys: readonly FlattenKey[],
	m: string,
	positional: boolean,
	directKey: string | undefined,
	always: { readonly optional: boolean; readonly preferred: string | undefined } | undefined
): SeatShape {
	if (always !== undefined) return alwaysFlattenShape(owner, k, keys, m, directKey, always.optional, always.preferred);
	if (positional) {
		const typeFor = (p: string, c: string): string => `${p} | ${c}[0]`;
		return {
			method: [
				`export const ${m} = <${PFV}, ${CF}>(parent: PF, child: CF) =>`,
				...countedArrow(owner, 1, [
					`	(config?: unknown, ${OPTS}): ReturnType<PF> =>`,
					`		config === undefined || _built(config) || ${asciiJson(k)} in Object(config) ? ${CALL_PO('config')} : ${CALL_PO(`${CALL_C}(config)`)};`
				])
			],
			typeFor
		};
	}
	const keyTests = isOneOf('key', keys.map(({ key }) => asciiJson(key)));
	const renames = Object.fromEntries(keys.filter(({ key, field }) => key !== field).map(({ key, field }) => [field, key]));
	const renamed = Object.keys(renames).length > 0;
	const outerKey = (field: string): string => renames[field] ?? field;
	const groupConfig = (c: string): string =>
		directKey !== undefined
			? `{ ${outerKey(directKey)}: ${c} }`
			: renamed
				? `RenameKeys<${c}, ${asciiJson(renames)}>`
				: c;
	const fieldOf = renamed
		? renamedField(keys)
		: 'key';
	const flattened = (p: string, c: string, config: string): string => {
		const groupKeys = `OmitEach<NonNullable<${groupConfig(config)}>, '$type'>`;
		return `WithoutGroup<${p}, ${groupKeys}> | (OmitEach<NonNullable<${p}>, '${k}'> & { readonly ${k}?: never } & (${groupConfig(`${c}[0]`)} | NoneOf<${groupKeys}>))`;
	};
	const buildGroup = directKey === undefined ? `${CALL_C}(inner)` : `${CALL_C}(inner[${asciiJson(directKey)}])`;
	return {
		method: [
			`export const ${m} = <${PF}, ${CF}>(parent: PF, child: CF) =>`,
			...countedArrow(owner, 1, [
			`	(config?: unknown, ${OPTS}): ReturnType<PF> => {`,
			`		if (typeof config !== 'object' || Array.isArray(config) || isNodeValue(config)) return ${CALL_PO('config')};`,
			`		const rest: Record<string, unknown> = {};`,
			`		const inner: Record<string, unknown> = {};`,
			`		let seated = false;`,
			`		for (const [key, value] of Object.entries(_o(config))) {`,
			`			if (${keyTests}) {`,
			`				inner[${fieldOf}] = value;`,
			`				seated = seated || value !== undefined;`,
			`			} else rest[key] = value;`,
			`		}`,
			`		return ${CALL_PO(`seated ? { ...rest, ${k}: ${buildGroup} } : rest`)};`,
			`	};`
			])
		],
		typeFor: flattened
	};
}

function alwaysFlattenShape(owner: RouteParent, k: string, keys: readonly FlattenKey[], m: string, directKey: string | undefined, optional: boolean, preferred: string | undefined): SeatShape {
	const groupOf = (config: string): string => (directKey === undefined ? config : `{ ${keys.find(({ field }) => field === directKey)?.key ?? directKey}${optional ? '?' : ''}: ${config} }`);
	const childOptions = preferred === undefined ? '' : `, { ${preferred}: (options as { readonly ${preferred}?: unknown } | undefined)?.${preferred} }`;
	const buildGroup = directKey === undefined ? `${CALL_C}(inner${childOptions})` : `${CALL_C}(inner[${asciiJson(directKey)}]${childOptions})`;
	return {
		method: [
			`export const ${m} = <${PF}, ${CF}>(parent: PF, child: CF) =>`,
			...countedArrow(owner, 1, [
			`	(config?: unknown, ${OPTS}): ReturnType<PF> => {`,
			`		if (isNodeValue(config) || ((typeof config !== 'object' || Array.isArray(config)) && config !== undefined && currentHandle()?.admit !== undefined)) return ${CALL_PO('config')};`,
			`		const rest: Record<string, unknown> = {};`,
			`		const inner: Record<string, unknown> = {};`,
			`		for (const [key, value] of Object.entries(_o(config ?? {}))) {`,
			...(keys.length === 0
				? [`			rest[key] = value;`]
				: [`			if (${isOneOf('key', keys.map(({ key }) => asciiJson(key)))}) inner[${renamedField(keys)}] = value;`, `			else rest[key] = value;`]),
			`		}`,
			`		if (rest[${asciiJson(k)}] !== undefined && currentHandle()?.admit !== undefined) throw new TypeError(${asciiJson(`${owner.kind}: undeclared config key '${k}'`)});`,
			`		return ${CALL_PO(`{ ...rest, ${k}: ${buildGroup} }`)};`,
			`	};`
			])
		],
		typeFor: (p, c, config, surface) =>
			keys.length === 0
				? `OmitEach<NonNullable<${p}>, '${k}'>`
				: `OmitEach<NonNullable<${p}>, '${k}'> & { readonly ${k}?: never } & ${groupOf(directKey !== undefined && surface === 'loose' ? `NonNullable<${config}>['${directKey}']` : `${c}[0]`)}`
	};
}

const PFS = 'PF extends (...args: never[]) => unknown';

function configTest(keys: readonly string[]): string {
	return `(e: unknown): boolean => isGroupConfig(e, ${keyTest(keys)})`;
}

function elementsShape(
	owner: RouteParent,
	k: string,
	groupKeys: readonly string[],
	m: string,
	spread: boolean,
	minimum: 0 | 1 | 2,
	{ generic, type }: MethodReturn,
	ownerTypeName?: string
): SeatShape {
	if (spread) {
		return {
			method: [
				`export const ${m} = <${PFS}, ${CF}${generic}>(parent: PF, child: CF) => {`,
				`	const isConfig = ${configTest(groupKeys)};`,
				`	return (...args: ${ownerTypeName === undefined ? 'ReadonlyArray<ArgsOf<PF>[number] | ArgsOf<CF>[0] | undefined>' : 'readonly unknown[]'}): ${type} =>`,
				`		_s<${type}>(parent)(...args.map((e) => (isConfig(e) ? ${CALL_C}(e) : e)));`,
				`};`
			],
			spread: true
		};
	}
	const seated = (p: string, c: string): string => {
		const item = `${c}[0] | (NonNullable<${p}> extends infer Q ? (Q extends { readonly ${k}?: infer E } ? (E extends readonly (infer I)[] ? I : never) : never) : never)`;
		return `${p} | (OmitEach<NonNullable<${p}>, '${k}'> & { ${k}: ${arrayTypeOf(minimum, `(${item})`, 'readonly')} })`;
	};
	return {
		method: [
			`export const ${m} = <${PF}, ${CF}>(parent: PF, child: CF) => {`,
			`	const isConfig = ${configTest(groupKeys)};`,
			...countedArrow(owner, 1, [
			`	return (config?: unknown, ${OPTS}): ReturnType<PF> => {`,
			`		if (config === undefined) return ${CALL_PO('config')};`,
			`		const seat = _o(config)[${asciiJson(k)}];`,
			`		if (!Array.isArray(seat)) return ${CALL_PO('config')};`,
			`		return ${CALL_PO(`{ ..._o(config), ${k}: seat.map((e) => (isConfig(e) ? ${CALL_C}(e) : e)) }`)};`,
			`	};`
			]),
			`};`
		],
		typeFor: seated
	};
}

function tupleShape(owner: RouteParent, k: string, m: string, optional: boolean): SeatShape {
	const seated = (p: string, c: string): string =>
		`${p} | (OmitEach<NonNullable<${p}>, '${k}'> & { ${k}: ${c}${optional ? ' | undefined' : ''} })`;
	return {
		method: [
			`export const ${m} = <${PF}, ${CF}>(parent: PF, child: CF) => {`,
			...countedArrow(owner, 1, [
			`	return (config?: unknown, ${OPTS}): ReturnType<PF> => {`,
			`		if (config === undefined) return ${CALL_PO('config')};`,
			`		const seat = _o(config)[${asciiJson(k)}];`,
			`		if (!Array.isArray(seat) || seat.length === 0) return ${CALL_PO('config')};`,
			`		return ${CALL_PO(`{ ..._o(config), ${k}: ${CALL_C}(...seat) }`)};`,
			`	};`
			]),
			`};`
		],
		typeFor: seated
	};
}

interface SeatEmission {
	readonly method: readonly string[];
	readonly apply: (parentExpr: ValueExpression, childRef: ValueExpression) => ValueExpression;
	readonly typeFor?: (parentParamType: string, childArgsType: string, childConfigType: string, surface: 'strict' | 'loose') => string;
	readonly groupTypeName: string;
	readonly child: FlavorRefs<ValueExpression>;
	readonly seatedChildRefs: readonly string[];
	readonly spread: boolean;
}

function preferredFacetOf(parent: AssembledNode, seat: FlattenSeat | FlattenedSeat): string | undefined {
	const preference = delimiterPreferenceOf(parent);
	return preference !== undefined && preference.open.storageKey === seat.slot.storageKey ? preference.facet.propertyName : undefined;
}

function flattenedKeysOf(seat: FlattenSeat | FlattenedSeat): readonly FlattenKey[] {
	if (!('keys' in seat)) throw new Error(`flattenedKeysOf: '${seat.group.kind}' in '${seat.slot.propertyName}' is not a flatten seat`);
	return seat.keys;
}

function seatEmission(
	parent: AssembledNode,
	parentKey: string,
	seat: FlattenSeat | FlattenedSeat,
	kind: 'flatten' | 'elements' | 'tuple',
	wires: PolymorphWires,
	nodeMap: NodeMap,
	forwardedTarget?: ForwardedSeats['target']
): SeatEmission {
	const sharedSlot =
		kind === 'elements' && forwardedTarget === undefined && (wires.byKind.get(parent.kind)?.elements ?? []).filter((other) => other.slot === seat.slot).length > 1;
	const m = methodName(
		parentKey,
		kind === 'flatten' ? `flatten$${seat.slot.propertyName}` : sharedSlot ? `${seat.slot.propertyName}$${seat.group.typeName}` : seat.slot.propertyName
	);
	const direct = resolveDirectFactorySlot(parent, nodeMap) !== undefined;
	const parentStorage = storageNodeOf(parent);
	const refs = seatChildRefs(seat.group, parent, wires);
	const child: FlavorRefs<ValueExpression> = refs.coerce === undefined && 'always' in seat && seat.always ? { ...refs, coerce: refs.strict } : refs;
	const s =
		kind === 'tuple'
			? tupleShape(routeParentOf(parent, wires), seat.slot.propertyName, m, !isRequired(seat.slot))
			: kind === 'flatten'
			? flattenShape(
					routeParentOf(parent, wires),
					seat.slot.propertyName,
					flattenedKeysOf(seat),
					m,
					direct,
					seat.directKey,
					'always' in seat && seat.always
						? {
								optional: seat.directKey !== undefined && !isRequired(storageNodeOf(seat.group).slots.find((slot) => slot.propertyName === seat.directKey)!),
								preferred: preferredFacetOf(parent, seat)
							}
						: undefined
				)
			: elementsShape(
					routeParentOf(parent, wires),
					seat.slot.propertyName,
					configKeysOf(seat.group),
					m,
					forwardedTarget !== undefined || parentStorage instanceof AssembledList || classifyFactoryShape(parent, nodeMap) === 'spread',
					isRequired(seat.slot) ? slotMinimum(seat.slot) : 0,
					foldItemsNodeOf(parent, nodeMap, wires.kindEntries) === undefined ? PARENT_RETURN : DECLARED_RETURN,
					forwardedTarget === undefined ? undefined : parent.typeName
				);
	return {
		method: s.method,
		apply: (pe, c) => combinatorCall(m, pe, c),
		...(s.typeFor === undefined ? {} : { typeFor: s.typeFor }),
		groupTypeName: seat.group.typeName,
		child,
		seatedChildRefs: refs.set === undefined ? [] : referencedValueNames(refs.strict),
		spread: s.spread === true
	};
}

interface SubEmission {
	readonly name: string;
	readonly set?: string;
	readonly method: readonly string[];
	readonly apply: ValueExpression;
	readonly type: TypeExpression;
	readonly refs: readonly string[];
	readonly coercible: boolean;
}

function emitSub(
	parent: AssembledNode,
	parentKey: string,
	sub: SubFactory,
	wires: PolymorphWires,
	nodeMap: NodeMap,
	paths: PathRefs,
	route: readonly string[],
	parentOverride?: FlavorRefs,
	methodKey?: string
): SubEmission | undefined {
	const m = methodName(parentKey, methodKey ?? sub.name);
	const p = parentOverride ?? parentRefs(parent, wires.coerceEmitted);
	const k = sub.slot.propertyName;
	const form = tokenFormOf(parent, sub, nodeMap);
	if (form !== undefined) {
		return methodKey === undefined
			? emitForm(parent, parentKey, form, wires, p, foldTypeOfPins(parent, form.pins, wires))
			: emitForm(parent, parentKey, { ...form, name: methodKey }, wires, p, undefined);
	}
	const positional = resolveDirectFactorySlot(parent, nodeMap) !== undefined;
	const leading = leadingOptionsOf(parent, nodeMap);

	const builtTypeHolding = (value: string | undefined): string | undefined =>
		value === undefined || methodKey !== undefined ? undefined : foldTypeHolding(parent, [{ slot: sub.slot, param: value }], wires);
	const returnOf = (built: string | undefined): MethodReturn => (built === undefined ? PARENT_RETURN : DECLARED_RETURN);

	if (sub.arm.via === 'value') {
		const slotInfo = resolveFieldStorageInfo(sub.slot, nodeMap);
		const val = valueStorageExpr(sub.arm.storage, slotInfo, wires.kindEntries);
		const built = builtTypeHolding(valueKindIdExpr(sub.arm.storage, slotInfo, wires.kindEntries));
		const s = shape(sub, k, positional, leading, undefined, m, mountCallOf(sub, nodeMap), looseRefusal(nodeMap), childShadow(sub, nodeMap, wires.kindEntries), returnOf(built), routeParentOf(parent, wires));
		const parentRef = p.coerce ?? p.strict;
		const type = verbatimType(functionTypeOf(s.paramFor(printTypeExpression(parentRef.type), undefined), built ?? returnTypeText(parentRef.type)));
		return { name: m, method: s.method, apply: combinatorCall(m, parentRef.value, verbatimValue(val)), type, refs: parentRef.refs, coercible: p.coerce !== undefined };
	}

	const c = childRefs(sub, wires, (kind) => seatBearing(wires, kind, parent.kind), paths);
	if (c === undefined) return undefined;
	const mergeKeys =
		sub.arm.path.length === 0 && sub.residual.length > 0 && sub.merges
			? armConfigKeys(sub, nodeMap, { isEmitted: wires.isEmitted })
			: undefined;
	const wrap: FlavorRefs = positional ? { strict: p.strict, coerce: p.coerce && p.strict } : p;
	const coercible = wrap.coerce !== undefined && c.coerce !== undefined;
	const parentRef = coercible ? wrap.coerce! : wrap.strict;
	const childRef = coercible ? c.coerce! : c.strict;
	const built = builtTypeHolding(returnTypeText(childRef.type));
	const s = shape(sub, k, positional, leading, mergeKeys, m, mountCallOf(sub, nodeMap), looseRefusal(nodeMap), childShadow(sub, nodeMap, wires.kindEntries), returnOf(built), routeParentOf(parent, wires));
	const type = verbatimType(functionTypeOf(s.paramFor(printTypeExpression(parentRef.type), printTypeExpression(childRef.type)), built ?? returnTypeText(parentRef.type)));
	return { name: m, set: c.set, method: s.method, apply: combinatorCall(m, parentRef.value, childRef.value), type, refs: refsOf(parentRef.refs, childRef.refs), coercible };
}

interface ReadForm {
	readonly given: FormArguments;
	readonly pins: readonly SlotPin[];
	readonly options: readonly SlotPin[];
	readonly optional: boolean;
	readonly beside: readonly string[];
}

function readFormOf(node: AssembledNode, form: Pick<BuilderForm, 'pins' | 'residual'>, beside: readonly string[], wires: PolymorphWires): ReadForm {
	const { nodeMap, kindEntries } = wires;
	const given = formArgumentsOf(node, form.residual, nodeMap, kindEntries);
	return {
		given,
		pins: form.pins.filter(({ slot }) => slot.registeredOption === undefined),
		options: form.pins.filter(({ slot }) => slot.registeredOption !== undefined),
		optional: given.shape === 'config' ? !form.residual.some(isRequired) : slotFilledWhenOmitted(given.slot, nodeMap),
		beside: [...registeredSlots(storageNodeOf(node)).map((slot) => slot.propertyName), ...beside]
	};
}

function withoutPins(config: string, pins: readonly SlotPin[]): string {
	return pins.length === 0 ? config : `OmitEach<${config}, ${pins.map(({ slot }) => asciiJson(slot.propertyName)).join(' | ')}>`;
}

function formRowOf(node: AssembledNode, { given, optional }: ReadForm, config: string, whole: string | undefined, surface: ArgumentRow, { nodeMap, kindEntries }: PolymorphWires): string {
	const mark = optional ? '?' : '';
	const options = registeredSlots(storageNodeOf(node)).length === 0 ? '' : `, options?: T.${node.typeName}.Options`;
	if (given.shape === 'config') return `[config${mark}: ${config}${options}]`;
	const key = asciiJson(given.slot.propertyName);
	if (given.shape === 'spread') return `FormItems<${config}, ${key}>${whole === undefined ? '' : ` | [config: ${whole}]`}`;
	const own = `[value${mark}: ${config}[${key}]${whole === undefined ? '' : ` | ${whole}`}${options}]`;
	return given.shape !== 'forwarded' ? own : `${own} | ${printTypeExpression(heldArgumentsType(given.slot, given.target, surface, nodeMap, kindEntries))}`;
}

export const formTypeName = (form: Pick<BuilderForm, 'name'>): string => pascalCase(form.name);

export function pinnedReads(pins: readonly SlotPin[], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly { readonly slot: AssembledNonterminal; readonly entry: KindEnumEntry }[] {
	return pins.flatMap(({ slot, storage }) => {
		const entry = valueKindEntry(storage, resolveFieldStorageInfo(slot, nodeMap), kindEntries);
		return entry === undefined ? [] : [{ slot, entry }];
	});
}

function formParams({ given, pins, optional }: ReadForm, parentType: string, childType: string | undefined, loose: LooseRefusal, words: TypeExpression | undefined): RefusingParams {
	const config = withoutPins(`ArgsOf<${parentType}>[0]`, pins);
	if (given.shape === 'config') return refusingConfig(pins.length === 0 ? config : withoutPins(`ConfigObject<ArgsOf<${parentType}>[0]>`, pins), parentType, loose, optional);
	const key = asciiJson(given.slot.propertyName);
	if (given.shape === 'spread') return refusingParam('items', `FormItems<${config}, ${key}>`, { rest: true, loose });
	const value = `FormValue<${config}, ${key}>`;
	if (given.shape === 'direct') return withTrailingParam(refusingParam('value', value, { optional, loose }), optionsOf(parentType));
	return refusingParam('args', `FormArgs<${config}, ${key}, ArgsOf<${childType}>, ${optional}>`, { rest: true, loose, ...(words === undefined ? {} : { words }) });
}

function formMethod(owner: RouteParent, name: string, { given, pins, options: preset, optional, beside }: ReadForm, takesConfig: boolean, { generic, type }: MethodReturn): readonly string[] {
	const pinned = pins.map(({ slot }) => `${quoteKey(slot.propertyName)}: pins${propertyRead(slot.propertyName)}`);
	const mount = `kind: number, pins: Readonly<Record<string, unknown>>${preset.length === 0 ? '' : ', preset: Record<string, unknown>'}`;
	const record = (...fields: readonly string[]): string => (fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`);
	const merged = (config: string): string => (pinned.length === 0 ? config : record(`...formConfig(${config}, kind, pins)`, ...pinned));
	const build = (config: string, rest: string): string => `_s<${type}>(parent)(${config}${rest})`;
	const options = preset.length === 0 ? 'options' : '_m(options, preset)';
	if (given.shape === 'config') {
		return [
			`export const ${name} = <${PFS}${generic}>(parent: PF, ${mount}) =>`,
			...countedArrow(owner, 1, [`	(config${optional ? '?' : ''}: unknown, options?: OptionsArg<PF>): ${type} => ${build(merged('config'), `, ${options}`)};`])
		];
	}
	const key = given.slot.propertyName;
	const read = `${asciiJson(key)}, kind, pins${beside.length === 0 ? '' : `, ${keyTest(beside)}`}`;
	const mounted = takesConfig ? mount : `${mount}, loose: boolean`;
	const asIs = (value: string): string => {
		const isConfig = `isFormConfig(${value}, ${read})`;
		if (!takesConfig) return `loose && ${isConfig}`;
		return given.shape === 'direct' ? `${isConfig} || isNodeOfKind(${value}, kind)` : isConfig;
	};
	const taken = (value: string, held: string): string => `${asIs(value)} ? ${merged(value)} : ${record(`${quoteKey(key)}: ${held}`, ...pinned)}`;
	switch (given.shape) {
		case 'direct':
			return [
				`export const ${name} = <${PFS}${generic}>(parent: PF, ${mounted}) =>`,
				...countedArrow(owner, 1, [`	(value${optional ? '?' : ''}: unknown, options?: OptionsArg<PF>): ${type} => ${build(taken('value', 'value'), `, ${options}`)};`])
			];
		case 'spread':
			return [
				`export const ${name} = <${PFS}${generic}>(parent: PF, ${mounted}) =>`,
				`	(...args: readonly unknown[]): ${type} => ${build(`args.length === 1 && ${taken('args[0]', 'restItems(args)')}`, '')};`
			];
		case 'forwarded':
			return [
				`export const ${name} = <${PFS}, ${CF}${generic}>(parent: PF, child: CF, held: number, ${mounted}) =>`,
				...forwardingArrow('child, 1', [`	(...args: readonly unknown[]): ${type} => ${build(`args.length === 1 && ${taken('args[0]', `formArgument(args, held, ${CALL_C})`)}`, '')};`])
			];
	}
}

function propertyRead(key: string): string {
	return quoteKey(key) === key ? `.${key}` : `[${asciiJson(key)}]`;
}

function formMount(node: AssembledNode, { given, pins, options }: ReadForm, child: ValueExpression | undefined, wires: PolymorphWires): ValueExpression[] {
	const { nodeMap, kindEntries } = wires;
	const idOf = (kind: string): ValueExpression => valueOfKindType(kindDiscriminantType(kind, nodeMap, kindEntries));
	const record = (chosen: readonly SlotPin[]): ValueExpression =>
		objectValue(chosen.map(({ slot, storage }) => ({ key: slot.propertyName, value: verbatimValue(valueStorageExpr(storage, resolveFieldStorageInfo(slot, nodeMap), kindEntries)) })), false);
	return [
		...(given.shape === 'forwarded' ? [child!, idOf(given.target.kind)] : []),
		idOf(node.kind),
		record(pins),
		...(options.length === 0 ? [] : [record(options)])
	];
}

function foldTypeHolding(node: AssembledNode, known: Extract<FoldInput, { readonly shape: 'slots' }>['reads'], { nodeMap, kindEntries }: PolymorphWires): string | undefined {
	if (known.length === 0) return undefined;
	const open = foldSlotsOf(node, nodeMap).filter(({ name }) => known.every(({ slot }) => slot.name !== name));
	return foldBuiltType(node, { shape: 'slots', reads: [...known, ...open.map((slot) => ({ slot, param: '{} | undefined' }))] }, nodeMap, kindEntries);
}

function foldTypeOfPins(node: AssembledNode, pins: readonly SlotPin[], wires: PolymorphWires): string | undefined {
	return foldTypeHolding(node, pinnedReads(pins, wires.nodeMap, wires.kindEntries).map(({ slot, entry }) => ({ slot, param: kindIdRef(entry) })), wires);
}

function emitForm(parent: AssembledNode, parentKey: string, form: BuilderForm, wires: PolymorphWires, refs: FlavorRefs, built: string | undefined): SubEmission {
	const { nodeMap, kindEntries } = wires;
	const name = methodName(parentKey, form.name);
	const read = readFormOf(parent, form, [], wires);
	const target = read.given.shape === 'forwarded' ? read.given.target : undefined;
	const child = target === undefined ? undefined : callableRefs(target, wires, (kind) => seatBearing(wires, kind, parent.kind));
	const on = refs.coerce ?? refs.strict;
	const from = child?.coerce ?? child?.strict;
	const words = target === undefined ? undefined : coercerShadow(target, nodeMap, kindEntries, false);
	const asks = read.given.shape === 'config' ? [] : [nameValue(LOOSE_PARAM)];
	const childType = from === undefined ? undefined : printTypeExpression(from.type);
	return {
		name,
		...(child?.set === undefined ? {} : { set: child.set }),
		method: formMethod(routeParentOf(parent, wires), name, read, false, built === undefined ? PARENT_RETURN : DECLARED_RETURN),
		apply: combinatorCall(name, on.value, ...formMount(parent, read, from?.value, wires), ...asks),
		type: verbatimType(functionTypeOf(formParams(read, printTypeExpression(on.type), childType, looseRefusal(nodeMap), words), built ?? returnTypeText(on.type))),
		refs: refsOf(on.refs, from?.refs ?? []),
		coercible: refs.coerce !== undefined
	};
}

function refuseTakenFormName({ node, forms = [], aliases }: PolymorphWireSet, routes: readonly { readonly name: string; readonly sub: SubFactory }[]): void {
	const taken = new Map([...routes.map(({ name, sub }) => [name, claimantOf(sub)] as const), ...aliases.map((alias) => [alias.name, alias.child.kind] as const)]);
	for (const { name } of forms) {
		const route = taken.get(name);
		if (route === undefined) continue;
		throw emitShapeFailure({ code: 'refine-config-invalid', ownerKind: node.kind, message: `refine(${node.kind}): the form '${name}' and the route to ${route} take the same name` });
	}
}

export interface WiringChunk {
	readonly name: string;
	readonly decls: readonly Decl[];
	readonly combinators: readonly string[];
	readonly seated: Readonly<Record<BuilderSurface, readonly string[]>>;
	readonly seatedRefs: Readonly<Record<BuilderSurface, readonly string[]>>;
}

export interface PolymorphsOverlay {
	readonly chunks: readonly WiringChunk[];
	readonly entryRows: ReadonlyMap<string, string>;
}

function declOf(name: string, ref: Ref): Decl {
	return { name, type: ref.type, value: ref.value, refs: ref.refs };
}

const PATH_MARK = '\u0000';

const returnTypeText = (type: TypeExpression): string => printTypeExpression(genericType('ReturnType', type));

const combinatorCall = (method: string, ...args: ValueExpression[]): ValueExpression => callValue(dottedValue('K', method), ...args);

function referencedDecls(decls: readonly Decl[], roots: readonly string[]): Decl[] {
	const byName = new Map(decls.map((decl) => [decl.name, decl]));
	const kept = new Set<string>();
	let frontier = roots;
	while (frontier.length > 0) {
		const found = [...new Set(frontier)].filter((name) => byName.has(name) && !kept.has(name));
		for (const name of found) kept.add(name);
		frontier = found.flatMap((name) => byName.get(name)!.refs);
	}
	return decls.filter((decl) => kept.has(decl.name));
}

export const SMTREE_TYPES = ['ArgsOf', 'ArmRows', 'CoOptionalRows', 'ConfigObject', 'ConfigSeat', 'ElementsOf', 'EmptyForm', 'FoldBuilt', 'FoldItems', 'FormArgs', 'FormItems', 'FormValue', 'NoneOf', 'OmitEach', 'OmitLeadingOption', 'OptionalConfigSeat', 'OptionsArg', 'RefuseUndeclared', 'RefusingInput', 'RenameKeys', 'Seat', 'ShadowedTextsAt', 'ShadowsTexts', 'StartingWith', 'WithoutGroup'];

function entryRowsByIrPath(
	rowKindByPath: ReadonlyMap<string, string>,
	sharedSetByPath: ReadonlyMap<string, string>,
	irKeyByRoot: ReadonlyMap<string, string>
): Map<string, string> {
	const out = new Map<string, string>();
	const collect = (root: string, irPrefix: string, seen: readonly string[]): void => {
		for (const [path, kind] of rowKindByPath) {
			if (path === root) out.set(irPrefix, kind);
			else if (path.startsWith(`${root}.`)) out.set(`${irPrefix}${path.slice(root.length)}`, kind);
		}
		for (const [path, shared] of sharedSetByPath) {
			if (!path.startsWith(`${root}.`) || seen.includes(shared)) continue;
			collect(shared, `${irPrefix}${path.slice(root.length)}`, [...seen, shared]);
		}
	};
	for (const [root, irKey] of irKeyByRoot) collect(root, irKey, [root]);
	return new Map([...out].sort(([a], [b]) => compareOrdinal(a, b)));
}

export function emitPolymorphsOverlay(
	config: InnerSideCtx & {
		readonly wires: PolymorphWires;
	}
): PolymorphsOverlay {
	const { nodeMap, wires } = config;
	const rowKindByPath = new Map<string, string>();
	const sharedSetByPath = new Map<string, string>();

	const chunks: OverlayChunk[] = [];
	const locals = new Map<string, Ref>();
	const pending = new Map<string, readonly string[]>();
	const paths: PathRefs = {
		refAt: (name, path) => {
			const key = String(pending.size);
			pending.set(key, [name, ...path]);
			return { value: path.reduce<ValueExpression>((object, step) => memberValue(object, step), nameValue(name)), type: typeIdentifier(`${PATH_MARK}${key}${PATH_MARK}`), usesBuilders: true, refs: [name] };
		}
	};
	const chainedByKind = new Map<string, Map<string, string[]>>();
	const emittedEntries = new Set<string>();
	const seatedEntries = new Set<string>();

	for (const kind of wires.order) {
		const wireSet = wires.byKind.get(kind)!;
		const uses = new Set<string>();
		const out: ChunkOut = { combinators: [], decls: [], seated: { loose: [], strict: [] }, seatedRefs: { loose: [], strict: [] } };
		const seats = seatsOf(wireSet, wires);
		if (wireSet.branched === true && (seats.length > 0 || wireSet.defaultSlot !== undefined)) {
			throw new Error(`[polymorphs] kind '${wireSet.node.kind}': an optional branch beside a seat is not typed`);
		}
		const seated = wireSet.branched === true ? composeBranch(wireSet, wires, config, out) : composeSeats(seats, wireSet, wires, config, out);
		const presetOn = seats.length > 0 || wireSet.branched === true ? seated?.refs : undefined;
		const forms = (wireSet.forms ?? []).map((form) => ({ key: form.name, ...emitForm(wireSet.node, wireSet.parentKey, form, wires, presetOn ?? parentRefs(wireSet.node, wires.coerceEmitted), foldTypeOfPins(wireSet.node, form.pins, wires) ?? `T.${wireSet.node.typeName}.${formTypeName(form)}.Bound`) }));
		if (seated !== undefined) for (const seat of seats) if (seat.child.set !== undefined) uses.add(seat.child.set);
		const formEntries = forms.map((emission): Member => {
			out.combinators.push(...emission.method);
			if (emission.set !== undefined) uses.add(emission.set);
			return { key: emission.key, ref: armRef(emission, out) };
		});
		const armEntries = new Map<string, ArmEntry>();
		const flat: { readonly name: string; readonly sub: SubFactory; readonly ref: Ref }[] = [];
		const built: { sub: SubFactory; entry: ArmEntry }[] = [];
		for (const sub of wireSet.subs) {
			if (isNamespaceArm(sub)) {
				const entry: ArmEntry = { sub, children: new Map() };
				built.push({ sub, entry });
				armEntries.set(sub.name, entry);
				continue;
			}
			if (isNestedNamespaceArm(sub, wires)) {
				built.push({ sub, entry: { sub, children: new Map() } });
				continue;
			}
			if (isConstantLeafArm(sub, wires)) continue;
			const emission = emitSub(wireSet.node, wireSet.parentKey, sub, wires, nodeMap, paths, [sub.name], presetOn);
			if (emission === undefined) continue;
			out.combinators.push(...emission.method);
			if (emission.set !== undefined) uses.add(emission.set);
			const entry: ArmEntry = { sub, ref: armRef(emission, out), children: new Map() };
			built.push({ sub, entry });
			if (nestingArmOf(sub, wireSet.subs, wires) === undefined) armEntries.set(sub.name, entry);
		}
		for (const { sub, entry } of built) {
			const under = nestingArmOf(sub, wireSet.subs, wires);
			if (under === undefined) continue;
			const parent = under.keys.slice(0, -1).reduce<ArmEntry | undefined>((at, key) => at?.children.get(key), armEntries.get(under.host));
			if (parent === undefined) flat.push({ name: sub.name, sub, ref: entry.ref! });
			else parent.children.set(under.keys[under.keys.length - 1]!, entry);
			for (const chain of childChains(sub, chainedByKind)) {
				if (sub.arm.via !== 'node') break;
				const chainedName = `${sub.name}$${chain}`;
				const chainedSub: SubFactory = { ...sub, name: chainedName, arm: { ...sub.arm, path: [...sub.arm.path, chain] } };
				const emission = emitSub(wireSet.node, wireSet.parentKey, chainedSub, wires, nodeMap, paths, chainedName.split('$'), presetOn, chainedName);
				if (emission === undefined || !emission.coercible) continue;
				out.combinators.push(...emission.method);
				if (emission.set !== undefined) uses.add(emission.set);
				entry.children.set(chain, { sub: chainedSub, ref: armRef(emission, out), children: new Map() });
			}
		}
		const chained = new Map<string, string[]>();
		composeAcrossSlots(wireSet, wires, nodeMap, presetOn, armEntries, out, chained, uses, paths);
		chainedByKind.set(kind, chained);
		const aliasRoutes = wireSet.aliases.map((alias) => {
			const route = variantRouteOf(alias.child, `${wireSet.parentKey}.${alias.name}`);
			if (route.set !== undefined) uses.add(route.set);
			return { name: alias.name, route };
		});
		if (armEntries.size === 0 && flat.length === 0 && seated === undefined && aliasRoutes.length === 0 && formEntries.length === 0) continue;
		emittedEntries.add(wireSet.node.kind);
		if (seated !== undefined) seatedEntries.add(wireSet.node.kind);
		refuseTakenFormName(wireSet, [...[...armEntries].map(([name, arm]) => ({ name, sub: arm.sub })), ...flat]);
		const key = wireSet.parentKey;
		const members: Member[] = [
			...formEntries,
			...[...armEntries].map(([name, arm]) => renderArm(name, arm)),
			...flat.map(({ name, ref }) => ({ key: name, ref })),
			...aliasRoutes.map(({ name, route }) => ({ key: name, ref: route.value }))
		];
		const callable = seated?.callable ?? (isHoistedCompound(wireSet.node) ? undefined : keyedRefOf(wireSet.node));
		const entryRef = withMembers(callable, false, members);
		locals.set(key, entryRef);
		const entry = declOf(key, entryRef);
		chunks.push({ kind, name: key, combinators: out.combinators, decls: out.decls, entry, seated: out.seated, seatedRefs: out.seatedRefs, uses });
	}

	function variantRouteOf(child: AssembledNode, path: string): VariantRoute {
		const entryKey = wires.keyByKind.get(child.kind);
		const kind = child.kind;
		rowKindByPath.set(path, kind);
		if (hasOneSurface(child)) {
			const builder = leafRefOf(child, wires.nodeMap);
			return { kind, value: builder, callable: builder };
		}
		if (entryKey !== undefined && wires.bundledKinds.has(child.kind) && !emittedEntries.has(child.kind)) {
			const entry = keyedRefOf(child);
			return { kind, value: entry, callable: entry };
		}
		const subFactories = entryKey !== undefined && emittedEntries.has(child.kind) ? entryKey : undefined;
		if (subFactories !== undefined && (seatedEntries.has(child.kind) || !isHoistedCompound(child))) {
			sharedSetByPath.set(path, subFactories);
			const entry = localRef(subFactories);
			return { kind, set: child.kind, value: entry, callable: entry };
		}
		const builder = wires.coerceEmitted(child) ? keyedRefOf(child) : leafRefOf(child, wires.nodeMap);
		if (subFactories === undefined) return { kind, value: builder, callable: builder };
		sharedSetByPath.set(path, subFactories);
		return { kind, set: child.kind, value: withMembers(builder, false, [{ spread: localRef(subFactories) }]), callable: builder };
	}

	const defaultRoutes = new Map<string, VariantRoute>();
	for (const parent of flattenedVariantParents(nodeMap)) {
		const members: Member[] = [];
		const uses = new Set<string>();
		let fallback: VariantRoute | undefined;
		for (const route of parent.variants) {
			const { name, child, nestedParentKey } = route;
			if (route.leaf === true) {
				if (route.unbuildable === true) continue;
				const id = kindDiscriminantType(child.kind, nodeMap, wires.kindEntries);
				members.push({ key: name, ref: { value: valueOfKindType(id), type: typeofType(printTypeExpression(id)), usesBuilders: false, refs: [] } });
				continue;
			}
			const target = nestedParentKey === undefined ? variantRouteOf(child, isBlankVariantName(route.name) ? parent.key : `${parent.key}.${name}`) : defaultRoutes.get(nestedParentKey);
			if (target?.set !== undefined) uses.add(target.set);
			if (route.default && target !== undefined) {
				if (isKindIdStored(child))
					throw emitShapeFailure({
						code: 'arm-default-without-content',
						ownerKind: parent.node.kind,
						message: `'${child.kind}' has no content to build, so it cannot be the default of '${parent.node.kind}'`,
						details: { arm: child.kind }
					});
				defaultRoutes.set(parent.key, target);
				rowKindByPath.set(parent.key, target.kind);
				fallback = target;
			}
			if (nestedParentKey !== undefined) {
				uses.add(child.kind);
				if (isBlankVariantName(route.name)) continue;
				sharedSetByPath.set(`${parent.key}.${name}`, nestedParentKey);
				members.push({ key: name, ref: localRef(nestedParentKey) });
				continue;
			}
			if (!isBlankVariantName(route.name)) members.push({ key: name, ref: (target as VariantRoute).value });
		}
		const otherForms = otherFormsOf(parent, nodeMap).map((other) => valueOfKindType(kindDiscriminantType(other.kind, nodeMap, wires.kindEntries)));
		const entryRef = withMembers(fallback?.callable, false, members, otherForms.length === 0 ? undefined : kindTestValue(otherForms));
		locals.set(parent.key, entryRef);
		const entry = declOf(parent.key, entryRef);
		chunks.push({ kind: parent.node.kind, name: parent.key, combinators: [], decls: [], entry, seated: { loose: [], strict: [] }, seatedRefs: { loose: [], strict: [] }, uses });
	}

	const resolved = new Map(
		[...pending].map(([key, [name, ...path]]) => {
			const base = locals.get(name!);
			return [key, (base === undefined ? undefined : memberAt(locals, base, path))?.type ?? routesType([name!, ...path])];
		})
	);
	const resolveText = (text: string): string => text.split(PATH_MARK).map((part, at) => (at % 2 === 1 ? printTypeExpression(resolved.get(part)!) : part)).join('');
	const resolveType = (type: TypeExpression): TypeExpression =>
		type.kind === 'verbatimType'
			? verbatimType(resolveText(type.text))
			: replaceTypeIdentifiers(type, (name) => (name.startsWith(PATH_MARK) ? resolved.get(name.split(PATH_MARK)[1]!) : undefined));
	const resolve = (decl: Decl): Decl => ({ ...decl, type: resolveType(decl.type) });
	const ordered = inDependencyOrder(chunks);
	const irKeyByRoot = new Map<string, string>([
		...bundleKeyedNodes(nodeMap).map((entry): [string, string] => [entry.exportName, entry.key]),
		...[...wires.flattened.values()].map((parent): [string, string] => [parent.key, parent.key])
	]);
	return {
		chunks: ordered.map((chunk) => ({
			name: chunk.name,
			decls: [...referencedDecls(chunk.decls, chunk.entry.refs), chunk.entry].map(resolve),
			combinators: chunk.combinators,
			seated: chunk.seated,
			seatedRefs: chunk.seatedRefs
		})),
		entryRows: entryRowsByIrPath(rowKindByPath, sharedSetByPath, irKeyByRoot)
	};
}
