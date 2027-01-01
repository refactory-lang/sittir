import type { NodeMap } from '../compiler/types.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { snakeToCamel } from '../compiler/model/node-map.ts';
import { admitsDepth, type RenderRules } from '../compiler/model/render-rules.ts';
import { findEntryForKindName, findEntryForLiteralText, type KindEntryLike } from '@semmetree/model/symbol-table';
import { supertypeMembersByDisplayName, type SupertypeMembers } from '../compiler/model/supertype-members.ts';
import { displayedKinds } from '../compiler/model/display-name.ts';
import {
	admitsArm,
	BLANK_ARM,
	collectSitePreferences,
	type PreferenceArm,
	type SitePreference
} from '../compiler/model/site-preferences.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { isDelimiterArm } from '../dsl/primitives/spacing.ts';
import type { HintAlias, HintBody, HintLeaf, OptionArm, OptionsEmitInput } from './inputs/consts-options.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import { literalType, objectType, printTypeExpression, propertyName, qualifiedIdentifier, typeIdentifier, unionType } from './type-expression.ts';
import { indentChars, newlineArms, whitespaceKindsOf, layoutKindsOf } from '../compiler/model/layout-kinds.ts';
import { addressSegments, addressSites, matchAddress, optionSlotsOf, type AddressedSite } from '../compiler/model/site-addresses.ts';
import { formatPreferencePath, parsePreferencePath, type PreferenceSegment } from '../dsl/primitives/preference-path.ts';
import { readOptionsBlock, type OptionsConfig, type OptionsDeclarations, listsMayBreak } from '../dsl/wire/options-block.ts';

export type ArmResolver = (arm: PreferenceArm) => OptionArm;

export function optionArmOf(kindEntries: readonly KindEnumEntry[]): ArmResolver {
	return (arm) => {
		if (arm.kind === undefined) {
			if (arm.value === BLANK_ARM) return { form: 'blank' };
			if (isDelimiterArm(arm.value)) return { form: 'delimiter', text: arm.value };
			throw emitShapeFailure({
				code: 'option-arm-kind-unknown',
				ownerKind: arm.value,
				message: `options: arm '${arm.value}' names no kind and is neither blank nor a delimiter member`
			});
		}
		const entry = findEntryForKindName(kindEntries, arm.kind);
		if (entry === undefined)
			throw emitShapeFailure({
				code: 'option-arm-kind-unknown',
				ownerKind: arm.kind,
				message: `options: arm '${arm.value}' names kind '${arm.kind}', which has no kind id`
			});
		return entry.nameless === true ? { form: 'nameless', id: entry.id } : { form: 'kind', member: entry.member };
	};
}

export function optionArmType(arm: OptionArm): TypeExpression {
	switch (arm.form) {
		case 'kind':
			return qualifiedIdentifier('TSKindId', arm.member);
		case 'nameless':
			return literalType(arm.id);
		case 'blank':
			return literalType(null);
		default:
			return qualifiedIdentifier(arm.text.slice(0, arm.text.lastIndexOf('.')), arm.text.slice(arm.text.lastIndexOf('.') + 1));
	}
}

export const optionArmsType = (arms: readonly OptionArm[]): TypeExpression => unionType(arms.map(optionArmType));

export const optionArmText = (arm: OptionArm): string => printTypeExpression(optionArmType(arm));

export const optionArmsText = (arms: readonly OptionArm[]): string => arms.map(optionArmText).join(' | ');

function distinctArms(arms: readonly OptionArm[]): OptionArm[] {
	const seen = new Set<string>();
	return arms.filter((arm) => {
		const text = optionArmText(arm);
		return !seen.has(text) && seen.add(text);
	});
}

export interface AddressBranchEntry {
	readonly path: string;
	readonly segments: readonly PreferenceSegment[];
	readonly children: readonly string[];
}

export interface AddressLeafEntry {
	readonly path: string;
	readonly arms: readonly OptionArm[];
	readonly canonical: readonly (readonly PreferenceSegment[])[];
	readonly segments: readonly PreferenceSegment[];
}

export interface AddressTables {
	readonly roots: readonly string[];
	readonly branches: readonly AddressBranchEntry[];
	readonly leaves: readonly AddressLeafEntry[];
	readonly depth: number;
}

export const EMPTY_ADDRESSES: AddressTables = { roots: [], branches: [], leaves: [], depth: 0 };

export function nestedKey(segment: PreferenceSegment, kindEntries: readonly KindEntryLike[]): string {
	switch (segment.kind) {
		case 'literal': {
			const entry = findEntryForLiteralText(kindEntries, segment.text);
			if (entry === undefined)
				throw emitShapeFailure({
					code: 'option-literal-unknown',
					message: `options: literal ${JSON.stringify(segment.text)} has no kind name`,
					details: { text: segment.text }
				});
			return entry.kind;
		}
		case 'index':
			return String(segment.value);
		case 'wildcard':
			return '_';
		default:
			return segment.name;
	}
}

export function optionKey(segment: PreferenceSegment, kindEntries: readonly KindEntryLike[]): string {
	return snakeToCamel(nestedKey(segment, kindEntries));
}

export interface DirectChild {
	readonly name: string;
	readonly key: string;
	readonly branch?: AddressBranchEntry;
	readonly leaf?: AddressLeafEntry;
}

export type ChildIndex = ReadonlyMap<string, readonly DirectChild[]>;

export function childIndexOf(addresses: AddressTables, kindEntries: readonly KindEntryLike[]): ChildIndex {
	const index = new Map<string, DirectChild[]>();
	const add = (segments: readonly PreferenceSegment[], entry: { branch?: AddressBranchEntry; leaf?: AddressLeafEntry }): void => {
		const last = segments[segments.length - 1]!;
		const parent = formatPreferencePath(segments.slice(0, -1));
		const bucket = index.get(parent) ?? [];
		bucket.push({ name: nestedKey(last, kindEntries), key: optionKey(last, kindEntries), ...entry });
		index.set(parent, bucket);
	};
	for (const b of addresses.branches) add(b.segments, { branch: b });
	for (const l of addresses.leaves) add(l.segments, { leaf: l });
	for (const bucket of index.values()) bucket.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
	return index;
}

export interface LayoutKindAliases {
	readonly whitespace: readonly OptionArm[];
	readonly layout: readonly OptionArm[];
}

export function layoutKindAliasesOf(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], sites: readonly SitePreference[] | undefined): LayoutKindAliases {
	const armOf = optionArmOf(kindEntries);
	const armsOf = (arms: readonly string[]): OptionArm[] => arms.map((arm) => armOf({ value: arm, kind: arm }));
	const whitespace = armsOf(whitespaceKindsOf(nodeMap));
	const depth = sites?.some((s) => admitsDepth({ arms: s.arms.map((arm) => arm.value) })) ?? false;
	return { whitespace, layout: depth ? armsOf(layoutKindsOf(nodeMap)) : whitespace };
}

export function layoutKindAliasOf(aliases: LayoutKindAliases | undefined, arms: readonly OptionArm[]): HintAlias | undefined {
	const text = optionArmsText(arms);
	if (aliases === undefined) return undefined;
	return text === optionArmsText(aliases.whitespace) ? 'WhitespaceKindId' : text === optionArmsText(aliases.layout) ? 'LayoutKindId' : undefined;
}

export interface HintRoot {
	readonly name: string;
	readonly key: string;
	readonly body: HintBody;
	readonly label: boolean;
}

export interface HintEmitter {
	readonly roots: readonly HintRoot[];
}

export function hintEmitterOf(addresses: AddressTables, kindEntries: readonly KindEntryLike[], aliases: LayoutKindAliases | undefined, kinds: ReadonlySet<string>): HintEmitter {
	const childIndex = childIndexOf(addresses, kindEntries);
	const bodyOf = (prefix: readonly PreferenceSegment[]): HintBody => ({
		members: (childIndex.get(formatPreferencePath(prefix)) ?? []).map((child) => ({
			key: child.key,
			hint: child.branch !== undefined ? bodyOf(child.branch.segments) : leafOf(child.leaf!)
		}))
	});
	const leafOf = (leaf: AddressLeafEntry): HintLeaf => {
		const alias = layoutKindAliasOf(aliases, leaf.arms);
		return alias === undefined ? { arms: leaf.arms } : { alias };
	};
	const roots = (childIndex.get(formatPreferencePath([])) ?? []).map((child) => {
		if (child.branch === undefined)
			throw emitShapeFailure({
				code: 'option-address-at-root',
				message: `options: address '${child.leaf!.path}' is a site at the root, which has no hint home`,
				details: { address: child.leaf!.path }
			});
		return { name: child.name, key: child.key, body: bodyOf(child.branch.segments), label: !kinds.has(child.name) };
	});
	return { roots };
}

export function hintType(hint: HintBody | HintLeaf): TypeExpression {
	if ('members' in hint) return objectType(hint.members.map((member) => ({ name: propertyName(member.key), readonly: true, optional: true, type: hintType(member.hint) })));
	return 'alias' in hint ? typeIdentifier(hint.alias) : optionArmsType(hint.arms);
}

export const hintText = (hint: HintBody | HintLeaf): string => printTypeExpression(hintType(hint));

export function deriveAddressTables(
	sites: readonly SitePreference[],
	kindEntries: readonly KindEntryLike[],
	nodeMap: NodeMap,
	armOf: ArmResolver,
	membersOf: SupertypeMembers,
	declared?: OptionsDeclarations
): AddressTables {
	const branches = new Map<string, Set<string>>();
	const branchSegments = new Map<string, readonly PreferenceSegment[]>();
	const leaves = new Map<string, { arms: readonly OptionArm[]; canonical: (readonly PreferenceSegment[])[]; segments: readonly PreferenceSegment[] }>();
	const roots = new Set<string>();
	let depth = 0;
	const assertSameSegments = (path: string, segments: readonly PreferenceSegment[]): void => {
		const prior = branchSegments.get(path) ?? leaves.get(path)?.segments;
		if (prior !== undefined && formatPreferencePath(prior) !== formatPreferencePath(segments)) {
			throw emitShapeFailure({
				code: 'option-address-conflict',
				message: `options: address '${path}' names two segments`,
				details: { address: path }
			});
		}
	};
	for (const site of addressSites(sites, kindEntries, nodeMap)) {
		const keys = site.path.map((segment) => nestedKey(segment, kindEntries));
		depth = Math.max(depth, keys.length);
		roots.add(keys[0]!);
		for (let i = 0; i < keys.length - 1; i++) {
			const path = keys.slice(0, i + 1).join('/');
			assertSameSegments(path, site.path.slice(0, i + 1));
			branchSegments.set(path, site.path.slice(0, i + 1));
			const children = branches.get(path) ?? new Set<string>();
			children.add(keys[i + 1]!);
			branches.set(path, children);
		}
		const siteArms = site.arms.map(armOf);
		const path = keys.join('/');
		const prior = leaves.get(path);
		if (prior !== undefined && optionArmsText(prior.arms) !== optionArmsText(siteArms))
			throw emitShapeFailure({
				code: 'option-address-conflict',
				message: `options: address '${path}' resolves to two types`,
				details: { address: path }
			});
		assertSameSegments(path, site.path);
		leaves.set(path, { arms: siteArms, canonical: [site.path], segments: site.path });
	}
	if (declared !== undefined) {
		const addressed = addressSites(sites, kindEntries, nodeMap);
		const optionSlot = optionSlotsOf(nodeMap);
		const reached = new Map<string, AddressedSite<SitePreference>[]>();
		for (const label of declared.labels) {
			const hits = matchAddress(addressSegments(label.address), addressed, membersOf, optionSlot);
			reached.set(label.label, [...(reached.get(label.label) ?? []), ...hits]);
		}
		for (const declaration of declared.declarations) {
			if (matchAddress(addressSegments(declaration.path), addressed, membersOf, optionSlot).length > 0) continue;
			const bound = (reached.get(declaration.path) ?? []).filter((site) => admitsArm(site, declaration.arm));
			if (bound.length === 0) continue;
			const declaredSegments = parsePreferencePath(declaration.path);
			const keys = declaredSegments.map((segment) => nestedKey(segment, kindEntries));
			depth = Math.max(depth, keys.length);
			roots.add(keys[0]!);
			for (let i = 0; i < keys.length - 1; i++) {
				const at = keys.slice(0, i + 1).join('/');
				assertSameSegments(at, declaredSegments.slice(0, i + 1));
				branchSegments.set(at, declaredSegments.slice(0, i + 1));
				const children = branches.get(at) ?? new Set<string>();
				children.add(keys[i + 1]!);
				branches.set(at, children);
			}
			assertSameSegments(keys.join('/'), declaredSegments);
			leaves.set(keys.join('/'), {
				arms: distinctArms(bound.flatMap((site) => site.arms.map(armOf))),
				canonical: bound.map((site) => site.path),
				segments: declaredSegments
			});
		}
	}

	for (const path of leaves.keys()) {
		if (branches.has(path))
			throw emitShapeFailure({
				code: 'option-address-conflict',
				message: `options: address '${path}' is both a site and a path`,
				details: { address: path }
			});
	}
	const byPath = <T extends { readonly path: string }>(a: T, b: T): number => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
	return {
		roots: [...roots].sort(),
		branches: [...branches].map(([path, children]) => ({ path, segments: branchSegments.get(path)!, children: [...children].sort() })).sort(byPath),
		leaves: [...leaves].map(([path, { arms, canonical, segments }]) => ({ path, arms, canonical, segments })).sort(byPath),
		depth
	};
}

export function addressTablesFor(
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	sites: readonly SitePreference[],
	optionsBlock?: OptionsConfig
): AddressTables {
	const declared =
		optionsBlock === undefined ? undefined : readOptionsBlock(optionsBlock, displayedKinds(nodeMap));
	return deriveAddressTables(sites, kindEntries, nodeMap, optionArmOf(kindEntries), supertypeMembersByDisplayName(nodeMap), declared);
}

export interface EmitOptionsConfig {
	readonly nodeMap: NodeMap;
	readonly kindEntries: readonly KindEnumEntry[];
	readonly renderRules: RenderRules;
	readonly options?: OptionsConfig;
	readonly layout?: unknown;
	readonly sites?: readonly SitePreference[];
	readonly addresses?: AddressTables;
}

export function optionsEmitInput(config: EmitOptionsConfig): OptionsEmitInput {
	const sites =
		config.sites ??
		collectSitePreferences({
			nodeMap: config.nodeMap,
			kindEntries: config.kindEntries,
			renderRules: config.renderRules,
			options: config.options
		});
	const aliases = layoutKindAliasesOf(config.nodeMap, config.kindEntries, sites);
	const addresses = config.addresses ?? addressTablesFor(config.nodeMap, config.kindEntries, sites, config.options);
	const hints = hintEmitterOf(addresses, config.kindEntries, aliases, displayedKinds(config.nodeMap));
	return {
		labels: hints.roots.filter((root) => root.label).map(({ key, body }) => ({ key, body })),
		indentChars: indentChars(config.nodeMap),
		newlineArms: newlineArms(config.nodeMap),
		width: listsMayBreak(config.layout)
	};
}
