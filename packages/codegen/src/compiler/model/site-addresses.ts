import { EMPTY_SEPARATOR_TOKEN, SEPARATOR_LABEL } from '../../dsl/primitives/spacing.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import type { SpacingAddress } from '../../types/spacing.ts';
import {
	comparePreferencePaths,
	parsePreferencePath,
	type PreferenceSegment
} from '../../dsl/primitives/preference-path.ts';
import { findEntryForKindName, type KindEntryLike } from '../../dsl/symbol-table.ts';
import type { NodeMap } from '../types.ts';
import { displayNameOf } from './display-name.ts';
import { AbstractAssembledCompound, AssembledSupertype, storageNodeOf, writtenWordOf, type AssembledNonterminal } from './node-map.ts';
import type { AddressLabel, PathDeclaration } from '../../dsl/wire/options-block.ts';
import type { SupertypeMembers } from './supertype-members.ts';
import type { SeamOrigin } from '../../types/rule.ts';
import type { EdgeArm } from './render-rules.ts';

export interface SiteAddressInput {
	readonly kind: string;
	readonly slot: string;
	readonly address: string;
	readonly label: string;
	readonly spacing?: SpacingAddress;
	readonly path?: readonly PreferenceSegment[];
	readonly edgeLiterals?: readonly string[];
	readonly edgeArm?: EdgeArm;
}

export type AddressedSite<T extends SiteAddressInput = SiteAddressInput> = T & {
	readonly path: readonly PreferenceSegment[];
	readonly cascadePaths?: readonly (readonly PreferenceSegment[])[];
	readonly parentPath?: readonly PreferenceSegment[];
};

export function addressSites<T extends SiteAddressInput>(
	sites: readonly T[],
	kindEntries: readonly KindEntryLike[],
	nodeMap: NodeMap
): AddressedSite<T>[] {
	return sites
		.map((site) => {
			const cascadePaths = cascadePathsOf(site, kindEntries, nodeMap);
			const path = pathOf(site, kindEntries, nodeMap);
			const parentPath = site.edgeArm === undefined ? undefined : [path[0]!, path[path.length - 1]!];
			return { ...site, path, ...(cascadePaths === undefined ? {} : { cascadePaths }), ...(parentPath === undefined ? {} : { parentPath }) };
		})
		.sort((a, b) => comparePreferencePaths(a.path, b.path));
}

export function cascadePathsOf(
	site: SiteAddressInput,
	kindEntries: readonly KindEntryLike[],
	nodeMap: NodeMap
): readonly (readonly PreferenceSegment[])[] | undefined {
	if (site.edgeLiterals === undefined || site.edgeLiterals.length === 0) return undefined;
	const own = displayNameOf(site.kind, nodeMap);
	const seam = site.spacing;
	if (seam?.at !== 'seam' || seam.token !== own) return undefined;
	return site.edgeLiterals.map((edgeLiteral) => {
		const text = anonTokenText(kindEntries, edgeLiteral);
		const literal: PreferenceSegment = text === undefined ? { kind: 'fieldName', name: edgeLiteral } : { kind: 'literal', text };
		return [{ kind: 'kind-match', name: own }, literal, { kind: 'name', name: seam.side }];
	});
}

export function pathOf(site: SiteAddressInput, kindEntries: readonly KindEntryLike[], nodeMap: NodeMap): readonly PreferenceSegment[] {
	if (site.path !== undefined) return site.path;
	const own = displayNameOf(site.kind, nodeMap);
	const kind: PreferenceSegment = { kind: 'kind-match', name: own };

	const spacing = site.spacing;
	if (spacing?.at === 'seam') {
		const side: PreferenceSegment = { kind: 'name', name: spacing.side };
		if (spacing.token === own) return [kind, side];
		const named = anonTokenText(kindEntries, spacing.token);
		const word = writtenWordOf(site.kind, { nodes: nodeMap.nodes, rules: nodeMap.normalizedRules, field: spacing.token });
		const text = word === undefined || word === named ? named : undefined;
		return text === undefined
			? [kind, { kind: 'fieldName', name: spacing.token }, side]
			: [kind, { kind: 'literal', text }, side];
	}

	if (spacing?.at === 'separator') {
		const text =
			spacing.token === EMPTY_SEPARATOR_TOKEN || spacing.token === own ? undefined : anonTokenText(kindEntries, spacing.token);
		const token: readonly PreferenceSegment[] = text === undefined ? [] : [{ kind: 'literal', text }];
		const separator: readonly PreferenceSegment[] = [
			{ kind: 'fieldName', name: site.slot },
			{ kind: 'name', name: 'separator' },
			...token
		];
		return spacing.side === undefined ? [kind, ...separator] : [kind, ...separator, { kind: 'name', name: spacing.side }];
	}

	if (spacing?.at === 'flank') {
		return [kind, { kind: 'fieldName', name: site.slot }, { kind: 'name', name: spacing.side }];
	}

	if (site.address === `${site.slot}_${site.label}`) {
		const label: PreferenceSegment = { kind: 'name', name: site.label };
		const slot: PreferenceSegment = { kind: 'fieldName', name: site.slot };
		return site.label === SEPARATOR_LABEL ? [kind, slot, label, { kind: 'name', name: 'kind' }] : [kind, slot, label];
	}

	return [kind, ...parsePreferencePath(site.address)];
}

function anonTokenText(kindEntries: readonly KindEntryLike[], token: string): string | undefined {
	const entry = findEntryForKindName(kindEntries, token);
	return entry?.anon === true ? entry.literalText : undefined;
}

export function matchAddress<T extends SiteAddressInput>(
	address: readonly PreferenceSegment[],
	sites: readonly AddressedSite<T>[],
	membersOf: SupertypeMembers,
	optionSlot?: OptionSlot
): AddressedSite<T>[] {
	return matchAddressWith(address, sites, membersOf, optionSlot).map((hit) => hit.site);
}

export type OptionSlot = (kind: string, field: string) => boolean;

export function optionTargetOf(nodeMap: NodeMap, site: { readonly kind: string; readonly slot: string }): AssembledSupertype | AssembledNonterminal | undefined {
	const nodeStorage = storageNodeOf(nodeMap.nodes.get(site.kind));
	if (nodeStorage instanceof AssembledSupertype) return nodeStorage;
	return nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.slots.find((candidate) => candidate.name === site.slot) : undefined;
}

export function optionSlotsOf(nodeMap: NodeMap): OptionSlot {
	return (kind, slot) => {
		const target = optionTargetOf(nodeMap, { kind, slot });
		return target !== undefined && !(target instanceof AssembledSupertype) && target.registeredOption !== undefined;
	};
}

export interface AddressHit<T extends SiteAddressInput> {
	readonly site: AddressedSite<T>;
	readonly cascade: boolean;
	readonly token?: number;
}

export function matchAddressWith<T extends SiteAddressInput>(
	address: readonly PreferenceSegment[],
	sites: readonly AddressedSite<T>[],
	membersOf: SupertypeMembers,
	optionSlot?: OptionSlot
): AddressHit<T>[] {
	const out: AddressHit<T>[] = [];
	const cascades = isWildcardHead(address);
	for (const site of sites) {
		if (isPrefixOf(address, site.path, membersOf, site.kind) || (site.parentPath !== undefined && isPrefixOf(address, site.parentPath, membersOf, site.kind))) {
			out.push({ site, cascade: false });
		} else if (cascades && site.cascadePaths !== undefined) {
			const token = site.cascadePaths.findIndex((path) => isPrefixOf(address, path, membersOf, site.kind));
			if (token >= 0) out.push({ site, cascade: true, token });
		}
	}
	if (process.env.DBG12 && JSON.stringify(address).includes('"end"')) console.error('MATCH', address.map((s) => ('name' in s ? s.name : s.kind)).join('/'), out.length, out.map(({ site }) => `${site.kind}:${site.path.map((s) => ('name' in s ? s.name : 'text' in s ? s.text : s.kind)).join('/')}${site.spacing === undefined ? '' : '(sp)'}`).join(' ; '));
	const field = address.at(-1);
	if (optionSlot === undefined || field?.kind !== 'fieldName') return out;
	return out.filter(({ site }) => site.path.length === address.length || !optionSlot(site.kind, field.name));
}

function isWildcardHead(address: readonly PreferenceSegment[]): boolean {
	const head = address[0];
	return head !== undefined && (head.kind === 'wildcard' || (head.kind === 'kind-match' && head.name === '_'));
}

function isPrefixOf(
	address: readonly PreferenceSegment[],
	path: readonly PreferenceSegment[],
	membersOf: SupertypeMembers,
	owner: string
): boolean {
	if (address.length > path.length) return false;
	for (let i = 0; i < address.length; i++) {
		const segment = address[i]!;
		const ownerMatch = i === 0 && segment.kind === 'kind-match' && segment.name === owner;
		if (!ownerMatch && !segmentMatches(segment, path[i]!, membersOf)) return false;
	}
	return true;
}

function segmentMatches(a: PreferenceSegment, b: PreferenceSegment, membersOf: SupertypeMembers): boolean {
	if (a.kind === 'wildcard') return true;
	if (a.kind !== b.kind) return false;
	switch (a.kind) {
		case 'index':
			return a.value === (b as { value: number }).value;
		case 'literal':
			return a.text === (b as { text: string }).text;
		case 'kind-match': {
			const name = (b as { name: string }).name;
			return a.name === '_' || a.name === name || (membersOf.get(a.name)?.includes(name) ?? false);
		}
		case 'fieldName':
		case 'name':
			return a.name === (b as { name: string }).name;
		default:
			return true;
	}
}

export type PreferenceOrigin = Exclude<SeamOrigin, 'fallback' | 'word-default'>;

function originOf(address: string): PreferenceOrigin {
	return addressSegments(address)[0]?.kind === 'wildcard' ? 'literal-default' : 'preference';
}

export function resolveLabels(
	declarations: readonly PathDeclaration[],
	labels: readonly AddressLabel[],
	sites: readonly AddressedSite[],
	membersOf: SupertypeMembers,
	requireHit: boolean = true,
	optionSlot?: OptionSlot
): Map<number, { readonly arm: string; readonly origin: PreferenceOrigin; readonly address: string }> {
	const indexOf = new Map(sites.map((site, i) => [site, i]));
	const armOfLabel = new Map(declarations.map((declaration) => [declaration.path, declaration.arm]));
	const labelled = new Set(labels.map((label) => label.label));

	const hitsOf = (address: string): { hits: Set<number>; cascaded: Map<number, number> } => {
		const hits = new Set<number>();
		const cascaded = new Map<number, number>();
		for (const { site, cascade, token } of matchAddressWith(addressSegments(address), sites, membersOf, optionSlot)) {
			const index = indexOf.get(site)!;
			hits.add(index);
			if (cascade) cascaded.set(index, token!);
		}
		return { hits, cascaded };
	};

	const entries: { address: string; arm: string; declared: boolean; hits: Set<number>; cascaded: Map<number, number> }[] = [];

	for (const label of labels) {
		const arm = armOfLabel.get(label.label);
		if (arm === undefined) throw emitShapeFailure({ code: 'option-address-invalid', message: `options: '${label.address}' resolves to no arm` });
		const { hits, cascaded } = hitsOf(label.address);
		if (hits.size === 0) {
			if (!requireHit) continue;
			throw emitShapeFailure({ code: 'option-address-invalid', message: `options: '${label.address}' names no site` });
		}
		entries.push({ address: label.address, arm, declared: false, hits, cascaded });
	}

	for (const declaration of declarations) {
		const { hits, cascaded } = hitsOf(declaration.path);
		if (hits.size === 0) {
			if (labelled.has(declaration.path) || !requireHit) continue;
			throw emitShapeFailure({ code: 'option-address-invalid', message: `options: '${declaration.path}' names no site` });
		}
		entries.push({ address: declaration.path, arm: declaration.arm, declared: true, hits, cascaded });
	}

	const tokenSetSite = (site: number): boolean => (sites[site]!.cascadePaths?.length ?? 0) > 1;
	const nestable = (entry: { hits: Set<number>; cascaded: Map<number, number> }): Set<number> =>
		new Set([...entry.hits].filter((site) => !(entry.cascaded.has(site) && tokenSetSite(site))));

	for (let i = 0; i < entries.length; i++) {
		for (let j = i + 1; j < entries.length; j++) {
			const refined = (entry: (typeof entries)[number], other: (typeof entries)[number]): Set<number> =>
				new Set([...nestable(entry)].filter((site) => !(entry.cascaded.has(site) && other.hits.has(site) && !other.cascaded.has(site))));
			const a = refined(entries[i]!, entries[j]!);
			const b = refined(entries[j]!, entries[i]!);
			if (![...a].some((site) => b.has(site))) continue;
			const nests = [...a].every((site) => b.has(site)) || [...b].every((site) => a.has(site));
			if (!nests) {
				throw emitShapeFailure({ code: 'option-address-invalid', message: 
					`options: '${entries[i]!.address}' and '${entries[j]!.address}' overlap without one containing the other`
				 });
			}
		}
	}

	const out = new Map<number, { readonly arm: string; readonly origin: PreferenceOrigin; readonly address: string }>();
	const order = overriddenFirst(
		[...entries].sort((a, b) => b.hits.size - a.hits.size || Number(a.declared) - Number(b.declared)),
		membersOf
	);
	const armOfToken = new Map<number, Map<number, string>>();
	for (const { arm, cascaded } of order) {
		for (const [site, token] of cascaded) {
			const byToken = armOfToken.get(site) ?? new Map<number, string>();
			byToken.set(token, arm);
			armOfToken.set(site, byToken);
		}
	}
	const unanimous = new Map<number, string>();
	for (const [site, byToken] of armOfToken) {
		const arms = [...byToken.values()];
		if (byToken.size === (sites[site]!.cascadePaths?.length ?? 1) && arms.every((arm) => arm === arms[0])) unanimous.set(site, arms[0]!);
	}
	const explicit = new Set(entries.flatMap((entry) => [...entry.hits].filter((site) => !entry.cascaded.has(site))));
	for (const { arm, hits, cascaded, address } of order) {
		const origin = originOf(address);
		for (const site of hits) {
			if (!cascaded.has(site)) out.set(site, { arm, origin, address });
			else if (unanimous.has(site) && !explicit.has(site)) out.set(site, { arm: unanimous.get(site)!, origin: 'cascade', address });
		}
	}
	return out;
}

function overriddenFirst<T extends { readonly address: string; readonly declared: boolean; readonly hits: ReadonlySet<number> }>(
	order: readonly T[],
	membersOf: SupertypeMembers
): T[] {
	const declared = order.filter((entry) => entry.declared).map((entry) => ({ entry, segments: addressSegments(entry.address) }));
	const overridden = new Set(
		declared
			.filter(({ entry, segments }) =>
				declared.some(
					(longer) =>
						longer.segments.length > segments.length &&
						longer.entry.hits.size === entry.hits.size &&
						[...entry.hits].every((site) => longer.entry.hits.has(site)) &&
						isPrefixOf(segments, longer.segments, membersOf, '')
				)
			)
			.map(({ entry }) => entry)
	);
	return [...order.filter((entry) => overridden.has(entry)), ...order.filter((entry) => !overridden.has(entry))];
}

export function addressSegments(text: string): readonly PreferenceSegment[] {
	const segments = parsePreferencePath(text);
	const head = segments[0];
	return head !== undefined && head.kind === 'name'
		? [{ kind: 'kind-match', name: head.name }, ...segments.slice(1)]
		: segments;
}
