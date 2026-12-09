import type { NodeMap } from '../types.ts';
import { emitShapeFailure, emitShapeFailures, type EmitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import { findEntryForLiteralText, type KindEntryLike } from '../../dsl/symbol-table.ts';
import { STRING } from '../../types/rule-types.ts'; // @rule-type-consts
import type { SeamOrigin } from '../../types/rule.ts';
import { DELIMITER_LABEL, SEPARATOR_LABEL, VARIANT_LABEL } from '../../dsl/primitives/spacing.ts';
import {
	storageNodeOf,
	layoutNodeOf,
	AbstractAssembledCompound,
	AssembledList,
	AssembledSupertype,
	AssembledNonterminal,
	delimiterMembersFor,
	isNodeRef,
	isRequired,
	isTerminalValue,
	storageKindOfRef,
	type AssembledNode,
	type NodeOrTerminal,
	type SeparatorTokenArm
} from './node-map.ts';
import { spacingSitesOf, type EdgeArm, type RenderRules, type SeatedChild } from './render-rules.ts';
import { readOptionsBlock, type OptionsConfig } from '../../dsl/wire/options-block.ts';
import { addressSegments, addressSites, matchAddress, resolveLabels } from './site-addresses.ts';
import { supertypeMembersByDisplayName } from './supertype-members.ts';
import { stampDelimiterFacets } from './delimiter-facets.ts';
import type { PreferenceSegment } from '../../dsl/primitives/preference-path.ts';
import type { SpacingAddress } from '../../types/spacing.ts';
import { displayNameOf, displayNameOfEntry, displayOfParserName, displayedKinds } from './display-name.ts';

const UNDECLARED_ARM = '';
export const BLANK_ARM = 'blank';
export const OPTION_DECLARATION_CANDIDATE_AND_SPACING_SITE = 'option-declaration-candidate-and-spacing-site';

export function admitsArm(site: { readonly arms: readonly PreferenceArm[] }, arm: string): boolean {
	return site.arms.some((candidate) => candidate.value === arm);
}

export function hasBlankArm(slot: AssembledNonterminal): boolean {
	return slot.registeredOption === 'choice' && !isRequired(slot);
}

export type PreferenceSource = 'declared' | 'spacing' | 'delimiter' | 'separator' | 'choice';

export interface PreferenceArm {
	readonly value: string;
	readonly kind?: string;
	readonly separatorArm?: SeparatorTokenArm;
}

export interface SitePreference {
	readonly kind: string;
	readonly slot: string;
	readonly address: string;
	readonly label: string;
	readonly arms: readonly PreferenceArm[];
	readonly defaultArm: string;
	readonly source: PreferenceSource;
	readonly origin?: SeamOrigin;
	readonly spacing?: SpacingAddress;
	readonly seat?: SeatedChild;
	readonly path?: readonly PreferenceSegment[];
	readonly edgeLiterals?: readonly string[];
	readonly edgeArm?: EdgeArm;
	readonly kindEdge?: true;
}

export interface SiteCandidate {
	readonly kind: string;
	readonly slot: string;
	readonly address: string;
	readonly label: string;
	readonly arms: readonly PreferenceArm[];
	readonly path: readonly PreferenceSegment[];
	readonly siteIndex?: number;
}

export interface SitePreferencesConfig {
	readonly nodeMap: NodeMap;
	readonly kindEntries: readonly (KindEntryLike & { readonly id: number })[];
	readonly renderRules?: RenderRules;
	readonly options?: OptionsConfig;
}

interface OptionRegistration {
	readonly site: SiteCandidate;
	readonly arm: string;
	readonly mode: 'spelling' | 'choice';
}

interface ResolvedPreferences {
	readonly sites: SitePreference[];
	readonly registrations: readonly OptionRegistration[];
}

export function registerOptions(config: SitePreferencesConfig): void {
	for (const { site, arm, mode } of resolveSitePreferences(config, false).registrations) registerSlot(config.nodeMap, site, arm, mode);
}

export function collectSitePreferences(config: SitePreferencesConfig): SitePreference[] {
	const sites = resolveSitePreferences(config, true).sites.filter((site) => !isUndeclaredSeparator(site));
	stampResolvedDefaults(sites, config.nodeMap);
	stampDelimiterFacets(config.nodeMap);
	return sites;
}

export function undeclaredSeparatorSites(config: SitePreferencesConfig): SitePreference[] {
	return resolveSitePreferences(config, false).sites.filter(isUndeclaredSeparator);
}

function ownsLayout(node: AssembledNode | undefined): boolean {
	return node === undefined || layoutNodeOf(node) === node;
}

function ownLayouts(nodeMap: NodeMap): [string, AssembledNode][] {
	return [...nodeMap.nodes].filter(([, node]) => ownsLayout(node));
}

function isUndeclaredSeparator(site: SitePreference): boolean {
	return site.source === 'separator' && site.defaultArm === UNDECLARED_ARM;
}

function resolveSitePreferences(config: SitePreferencesConfig, requireHit: boolean): ResolvedPreferences {
	const out: SitePreference[] = [];
	const candidates: SiteCandidate[] = [];
	for (const [kind, node] of ownLayouts(config.nodeMap)) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound)) continue;
		for (const slot of nodeStorage.slots) {
			if (slot.name === undefined) continue;
			const candidate = choiceCandidate(kind, slot, config);
			if (candidate) candidates.push(candidate);
		}
	}
	for (const [kind, node] of ownLayouts(config.nodeMap)) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledSupertype)) continue;
		const candidate = variantChoiceCandidate(kind, nodeStorage, config);
		if (candidate) candidates.push(candidate);
	}
	if (config.renderRules !== undefined) {
		for (const site of spacingSitesOf(config.renderRules, config.nodeMap)) {
			if (!ownsLayout(config.nodeMap.nodes.get(site.kind))) continue;
			const arms = site.arms;
			out.push({
				kind: site.kind,
				slot: site.slot,
				address: site.address,
				label: site.label,
				arms: arms.map((arm) => ({ value: arm, kind: arm })),
				defaultArm: site.defaultArm,
				source: 'spacing',
				spacing: site.spacing,
				...(site.origin === undefined ? {} : { origin: site.origin }),
				...(site.seat === undefined ? {} : { seat: site.seat }),
				...(site.path === undefined ? {} : { path: site.path }),
				...(site.edgeLiterals === undefined ? {} : { edgeLiterals: site.edgeLiterals }),
				...(site.edgeArm === undefined ? {} : { edgeArm: site.edgeArm }),
				...(site.kindEdge === undefined ? {} : { kindEdge: site.kindEdge })
			});
		}
	}
	for (const [kind, node] of ownLayouts(config.nodeMap)) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledList)) continue;
		const slot = nodeStorage.slots[0]?.name;
		const members = delimiterMembersFor(nodeStorage);
		if (slot === undefined || members.length === 0) continue;
		const address = `${slot}_${DELIMITER_LABEL}`;
		out.push({ kind, slot, address, label: DELIMITER_LABEL, arms: members.map((value) => ({ value })), defaultArm: 'Delimiter.None', source: 'delimiter' });
	}
	for (const [kind, node] of ownLayouts(config.nodeMap)) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledList) || nodeStorage.separatorRule === undefined) continue;
		const slot = nodeStorage.slots[0]?.name;
		if (slot === undefined) continue;
		const arms = separatorArms(nodeStorage, config);
		const address = `${slot}_${SEPARATOR_LABEL}`;
		out.push({
			kind,
			slot,
			address,
			label: SEPARATOR_LABEL,
			arms,
			defaultArm: UNDECLARED_ARM,
			source: 'separator'
		});
	}
	return withDeclaredArms(out, candidates, config, requireHit);
}

function stampResolvedDefaults(sites: readonly SitePreference[], nodeMap: NodeMap): void {
	for (const site of sites) {
		const nodeStorage = storageNodeOf(nodeMap.nodes.get(site.kind));
		if (!(nodeStorage instanceof AssembledList)) continue;
		if (site.source === 'delimiter') nodeStorage.resolvedDelimiterArm = site.defaultArm;
		else if (site.source === 'separator') nodeStorage.resolvedSeparatorArm = site.defaultArm;
	}
}

function withDeclaredArms(
	sites: readonly SitePreference[],
	candidates: readonly SiteCandidate[],
	config: SitePreferencesConfig,
	requireHit: boolean
): ResolvedPreferences {
	if (config.options === undefined) return { sites: [...sites], registrations: [] };
	const kinds = displayedKinds(config.nodeMap);
	const { declarations, labels } = readOptionsBlock(config.options, kinds);
	if (declarations.length === 0) return { sites: [...sites], registrations: [] };

	const addressed = addressSites(
		[...sites.map((site, siteIndex) => ({ ...site, siteIndex })), ...candidates],
		config.kindEntries,
		config.nodeMap
	);
	const membersOf = supertypeMembersByDisplayName(config.nodeMap);

	const armOfLabel = new Map(declarations.map((declaration) => [declaration.path, declaration.arm]));
	const mixed: EmitShapeFailure[] = [];
	for (const { address, arm } of [
		...declarations.map((declaration) => ({ address: declaration.path, arm: declaration.arm })),
		...labels.map((label) => ({ address: label.address, arm: armOfLabel.get(label.label)! }))
	]) {
		const hits = matchAddress(addressSegments(address), addressed, membersOf);
		if (hits.length > 0 && !hits.some((site) => admitsArm(site, arm))) {
			throw emitShapeFailure({ code: 'option-site-invalid', message: 
				`options: '${address}' is '${arm}', which no site it names admits (${[...new Set(hits.flatMap((site) => site.arms.map((a) => a.value)))].join(', ')})`
			 });
		}
		const candidate = hits.find((site) => site.siteIndex === undefined);
		const spacing = hits.find((site) => 'source' in site && site.source === 'spacing');
		if (candidate !== undefined && spacing !== undefined) mixed.push(candidateAndSpacingSite(address, candidate, spacing, config.nodeMap));
	}
	if (mixed.length > 0) throw emitShapeFailures(mixed);

	const out = [...sites];
	const registrations: OptionRegistration[] = [];
	for (const [index, { arm, origin }] of resolveLabels(declarations, labels, addressed, membersOf, requireHit)) {
		const site = addressed[index]!;
		if (!admitsArm(site, arm)) continue;
		if (site.siteIndex === undefined) {
			const isSpelling = site.arms.every((candidate) => candidate.kind === undefined);
			registrations.push({ site, arm, mode: isSpelling ? 'spelling' : 'choice' });
			if (isSpelling) continue;
			const { kind, slot, address, label, arms, path } = site;
			out.push({ kind, slot, address, label, arms, path, defaultArm: arm, source: 'choice', origin });
			continue;
		}
		out[site.siteIndex] = { ...sites[site.siteIndex]!, defaultArm: arm, origin };
	}
	return { sites: out, registrations };
}

function candidateAndSpacingSite(address: string, candidate: SiteCandidate, spacing: Pick<SitePreference, 'kind' | 'address'>, nodeMap: NodeMap): EmitShapeFailure {
	const choice = `${displayNameOf(candidate.kind, nodeMap)}${candidate.slot === '' ? '' : `.${candidate.slot}`}`;
	return {
		code: OPTION_DECLARATION_CANDIDATE_AND_SPACING_SITE,
		ownerKind: candidate.kind,
		message: `options: '${address}' names both the option ${choice} and the spacing site ${displayNameOf(spacing.kind, nodeMap)} ${spacing.address}; an option is registered before spacing sites exist, so one declaration may not name both`,
		proposal: `Write a declaration that names only ${choice}, and another for the spacing site.`,
		details: { address, option: choice, spacingSite: spacing.address }
	};
}

function registerSlot(nodeMap: NodeMap, site: SiteCandidate, arm: string, mode: 'spelling' | 'choice'): void {
	const nodeStorage = storageNodeOf(nodeMap.nodes.get(site.kind));
	if (nodeStorage instanceof AssembledSupertype) {
		nodeStorage.optionDefaultArm = arm;
		return;
	}
	const slot = nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.slots.find((candidate) => candidate.name === site.slot) : undefined;
	if (slot === undefined) return;
	slot.optionDefaultArm = arm;
	slot.optionDefaultKind = site.arms.find((candidate) => candidate.value === arm)?.kind;
	slot.registeredOption = mode;
	if (mode === 'choice') slot.storageInfo = undefined;
}

function separatorArms(node: AssembledList, config: SitePreferencesConfig): PreferenceArm[] {
	return node.separatorTokenArms.map((arm) => {
		const kind = separatorArmKind(arm, node, config);
		return { value: kind, kind, separatorArm: arm };
	});
}

function separatorArmKind(arm: SeparatorTokenArm, node: AssembledList, config: SitePreferencesConfig): string {
	if (arm.type === STRING) {
		const name = tokenKind(arm.value, config);
		if (name === undefined) throw emitShapeFailure({ code: 'separator-token-without-kind', message: `defaults: separator token '${arm.value}' of ${displayNameOf(node.kind, config.nodeMap)} has no kind in the catalog` });
		return name;
	}
	const entry = arm.kindId === undefined ? undefined : config.kindEntries.find((candidate) => candidate.id === arm.kindId);
	if (entry === undefined) throw emitShapeFailure({ code: 'separator-token-without-kind', message: `defaults: separator token '${arm.name}' of ${displayNameOf(node.kind, config.nodeMap)} has no kind in the catalog` });
	return displayNameOfEntry(entry, config.kindEntries);
}

function tokenKind(text: string, config: SitePreferencesConfig): string | undefined {
	const entry = findEntryForLiteralText(config.kindEntries, text);
	return entry === undefined ? undefined : displayNameOfEntry(entry, config.kindEntries);
}

function armKind(v: NodeOrTerminal, config: SitePreferencesConfig): string | undefined {
	if (v.parseKind !== undefined) return displayOfParserName(v.parseKind.name);
	const storage = v.resolvedKind ?? (isNodeRef(v) ? storageKindOfRef(v.node) : undefined);
	if (storage !== undefined) return config.nodeMap.droppedKinds?.has(storage) === true ? undefined : displayNameOf(storage, config.nodeMap);
	return isTerminalValue(v) ? tokenKind(v.value, config) : undefined;
}

function armValue(v: NodeOrTerminal, kind: string | undefined): string | undefined {
	return isTerminalValue(v) ? v.value : (v.variant ?? kind);
}

function armsOf(values: readonly NodeOrTerminal[], config: SitePreferencesConfig): PreferenceArm[] | undefined {
	const arms: PreferenceArm[] = [];
	for (const v of values) {
		const armK = armKind(v, config);
		const value = armValue(v, armK);
		if (value === undefined) return undefined;
		arms.push({ value, ...(armK === undefined ? {} : { kind: armK }) });
	}
	return arms;
}

function variantChoiceCandidate(
	kind: string,
	node: AssembledSupertype,
	config: SitePreferencesConfig
): SiteCandidate | undefined {
	const variants = node.variantSubtypes;
	const arms = variants === undefined ? undefined : armsOf(variants, config);
	if (arms === undefined) return undefined;
	const name = displayNameOf(kind, config.nodeMap);
	return {
		kind,
		slot: '',
		address: VARIANT_LABEL,
		label: VARIANT_LABEL,
		arms,
		path: [
			{ kind: 'kind-match', name },
			{ kind: 'name', name: VARIANT_LABEL }
		]
	};
}

function choiceCandidate(
	kind: string,
	slot: AssembledNonterminal,
	config: SitePreferencesConfig
): SiteCandidate | undefined {
	const valued = armsOf(slot.values, config);
	if (valued === undefined) return undefined;
	const blank = !isRequired(slot) && valued.every((arm) => arm.kind !== undefined);
	const arms = blank ? [...valued, { value: BLANK_ARM }] : valued;
	if (arms.length < 2) return undefined;
	const name = slot.name!;
	return {
		kind,
		slot: name,
		address: name,
		label: name,
		arms,
		path: [
			{ kind: 'kind-match', name: displayNameOf(kind, config.nodeMap) },
			{ kind: 'fieldName', name }
		]
	};
}
