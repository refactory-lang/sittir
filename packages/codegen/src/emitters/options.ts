import { GENERATED_HEADER, asciiJson } from '../util/generated-source.ts';
import type { NodeMap } from '../compiler/types.ts';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { snakeToCamel } from '../compiler/model/node-map.ts';
import { admitsDepth, type RenderRules } from '../compiler/model/render-rules.ts';
import { findEntryForKindName, findEntryForLiteralText, type KindEntryLike } from '@sittir/model/symbol-table';
import { supertypeMembersByDisplayName, type SupertypeMembers } from '../compiler/model/supertype-members.ts';
import { displayedKinds } from '../compiler/model/display-name.ts';
import {
	admitsArm,
	BLANK_ARM,
	collectSitePreferences,
	type PreferenceArm,
	type SitePreference
} from '../compiler/model/site-preferences.ts';
import { kindIdRef } from './kind-discriminant.ts';
import type { KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { DELIMITER_IMPORT } from './shared.ts';
import { indentChars, newlineArms, whitespaceKindsOf, layoutKindsOf } from '../compiler/model/layout-kinds.ts';
import { addressSegments, addressSites, matchAddress, optionSlotsOf, type AddressedSite } from '../compiler/model/site-addresses.ts';
import { formatPreferencePath, parsePreferencePath, type PreferenceSegment } from '../dsl/primitives/preference-path.ts';
import { readOptionsBlock, type OptionsConfig, type OptionsDeclarations, listsMayBreak } from '../dsl/wire/options-block.ts';

export type ArmTypeResolver = (arm: PreferenceArm) => string;

export function kindIdArmType(kindEntries: readonly KindEnumEntry[]): ArmTypeResolver {
	return (arm) => {
		if (arm.kind === undefined) return arm.value === BLANK_ARM ? 'null' : arm.value;
		const entry = findEntryForKindName(kindEntries, arm.kind);
		if (entry === undefined)
			throw emitShapeFailure({
				code: 'option-arm-kind-unknown',
				ownerKind: arm.kind,
				message: `options: arm '${arm.value}' names kind '${arm.kind}', which has no kind id`
			});
		return kindIdRef(entry);
	};
}

function unionOf(parts: Iterable<string>): string {
	return [...new Set([...parts].flatMap((p) => p.split(' | ')))].join(' | ');
}

export interface AddressBranchEntry {
	readonly path: string;
	readonly segments: readonly PreferenceSegment[];
	readonly children: readonly string[];
}

export interface AddressLeafEntry {
	readonly path: string;
	readonly type: string;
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
	readonly whitespaceType: string;
	readonly layoutType: string;
}

export function layoutKindAliasesOf(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[], sites: readonly SitePreference[] | undefined): LayoutKindAliases {
	const armType = kindIdArmType(kindEntries);
	const typeOf = (arms: readonly string[]): string => arms.map((arm) => armType({ value: arm, kind: arm })).join(' | ');
	const spacingType = typeOf(whitespaceKindsOf(nodeMap));
	const depth = sites?.some((s) => admitsDepth({ arms: s.arms.map((arm) => arm.value) })) ?? false;
	return { whitespaceType: spacingType, layoutType: depth ? typeOf(layoutKindsOf(nodeMap)) : spacingType };
}

export function layoutKindAliasName(aliases: LayoutKindAliases | undefined): (type: string) => string {
	return (type) => (type === aliases?.whitespaceType ? 'WhitespaceKindId' : type === aliases?.layoutType ? 'LayoutKindId' : type);
}

export interface HintRoot {
	readonly name: string;
	readonly key: string;
	readonly hint: string;
	readonly label: boolean;
}

export interface HintEmitter {
	readonly roots: readonly HintRoot[];
}

export function hintEmitterOf(addresses: AddressTables, kindEntries: readonly KindEntryLike[], aliases: LayoutKindAliases | undefined, kinds: ReadonlySet<string>): HintEmitter {
	const alias = layoutKindAliasName(aliases);
	const childIndex = childIndexOf(addresses, kindEntries);
	const bodyOf = (prefix: readonly PreferenceSegment[]): string => {
		const members = (childIndex.get(formatPreferencePath(prefix)) ?? []).map((child) =>
			child.branch !== undefined
				? `readonly ${child.key}?: ${bodyOf(child.branch.segments)}`
				: `readonly ${child.key}?: ${alias(child.leaf!.type)}`
		);
		return `{ ${members.join('; ')} }`;
	};
	const roots = (childIndex.get(formatPreferencePath([])) ?? []).map((child) => {
		if (child.branch === undefined)
			throw emitShapeFailure({
				code: 'option-address-at-root',
				message: `options: address '${child.leaf!.path}' is a site at the root, which has no hint home`,
				details: { address: child.leaf!.path }
			});
		return { name: child.name, key: child.key, hint: bodyOf(child.branch.segments), label: !kinds.has(child.name) };
	});
	return { roots };
}

export function deriveAddressTables(
	sites: readonly SitePreference[],
	kindEntries: readonly KindEntryLike[],
	nodeMap: NodeMap,
	armType: ArmTypeResolver,
	membersOf: SupertypeMembers,
	declared?: OptionsDeclarations
): AddressTables {
	const branches = new Map<string, Set<string>>();
	const branchSegments = new Map<string, readonly PreferenceSegment[]>();
	const leaves = new Map<string, { type: string; canonical: (readonly PreferenceSegment[])[]; segments: readonly PreferenceSegment[] }>();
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
		const type = site.arms.map(armType).join(' | ');
		const path = keys.join('/');
		const prior = leaves.get(path);
		if (prior !== undefined && prior.type !== type)
			throw emitShapeFailure({
				code: 'option-address-conflict',
				message: `options: address '${path}' resolves to two types`,
				details: { address: path }
			});
		assertSameSegments(path, site.path);
		leaves.set(path, { type, canonical: [site.path], segments: site.path });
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
				type: unionOf(bound.map((site) => site.arms.map(armType).join(' | '))),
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
		leaves: [...leaves].map(([path, { type, canonical, segments }]) => ({ path, type, canonical, segments })).sort(byPath),
		depth
	};
}

export interface OptionsModuleInputs {
	readonly layoutKindAliases?: LayoutKindAliases;
	readonly hints?: HintEmitter;
	readonly indentChars?: readonly string[];
	readonly newlineArms?: readonly string[];
	readonly width?: boolean;
}

export function renderOptionsModule(inputs: OptionsModuleInputs = {}): string {
	const labels = (inputs.hints?.roots ?? []).filter((root) => root.label);
	const labelText = labels.map((l) => l.hint).join(' ');
	const imports = /\bTSKindId\./.test(labelText) ? ['TSKindId'] : [];
	const L: string[] = [GENERATED_HEADER, ''];
	L.push("import type { DerivedOptions } from '@sittir/types';");
	if (/\bDelimiter\./.test(labelText)) L.push(DELIMITER_IMPORT);
	const kindImports = inputs.layoutKindAliases === undefined ? [] : ['WhitespaceKindId', 'LayoutKindId'];
	if (imports.length + kindImports.length > 0) L.push(`import type { ${[...imports, ...kindImports].join(', ')} } from './types.js';`);
	L.push("import type * as T from './types.js';", '');
	if (inputs.layoutKindAliases === undefined) {
		L.push('export type WhitespaceKindId = never;', '');
		L.push('export type LayoutKindId = never;', '');
	} else {
		L.push('export type { WhitespaceKindId, LayoutKindId };', '');
	}
	const indentChars = inputs.indentChars ?? [];
	L.push(`export type IndentChar = ${indentChars.length === 0 ? 'never' : indentChars.map((c) => asciiJson(c)).join(' | ')};`, '');
	const arms = inputs.newlineArms ?? [];
	L.push(`export type LineEnding = ${arms.length === 0 ? 'never' : arms.map((arm) => asciiJson(arm)).join(' | ')};`, '');
	L.push('/// The virtual kinds the grammar declares beside its node kinds, by the sites bound to them.');
	L.push('export interface LabelOptions {');
	for (const l of labels) L.push(`\treadonly ${l.key}?: ${l.hint};`);
	L.push('}', '');
	const width = inputs.width === true ? ', true' : '';
	L.push(`export type Options = DerivedOptions<T.OptionsHintMap, IndentChar, LineEnding${width}> & LabelOptions;`, '');
	return L.join('\n');
}

export function addressTablesFor(
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	sites: readonly SitePreference[],
	optionsBlock?: OptionsConfig
): AddressTables {
	const declared =
		optionsBlock === undefined ? undefined : readOptionsBlock(optionsBlock, displayedKinds(nodeMap));
	return deriveAddressTables(sites, kindEntries, nodeMap, kindIdArmType(kindEntries), supertypeMembersByDisplayName(nodeMap), declared);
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

export function emitOptions(config: EmitOptionsConfig): string {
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
	return renderOptionsModule({
		layoutKindAliases: aliases,
		hints: hintEmitterOf(addresses, config.kindEntries, aliases, displayedKinds(config.nodeMap)),
		indentChars: indentChars(config.nodeMap),
		newlineArms: newlineArms(config.nodeMap),
		width: listsMayBreak(config.layout)
	});
}
