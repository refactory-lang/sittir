import type { SeamOrigin } from '@semmetree/model/rule';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { ERROR_KIND_ID, ERROR_KIND_NAME } from '@semmetree/model/error-kind';
import type { KindEntryLike } from '@semmetree/model/symbol-table';
import { findEntryForKindName, modelKindOfEntry } from '@semmetree/model/symbol-table';
import { Delimiter } from '@semmetree/model/delimiter';
import { AssembledLeaf, admittedIdsOf, separatorTextOfArm, storageNodeOf } from '../compiler/model/node-map.ts';
import { isOwnText } from '../compiler/model/interior.ts';
import {
	depthDeclarationsOf,
	LAYOUT_KIND_BITS,
	leafEdgesOf,
	terminatorOnlyKinds
} from '../compiler/model/layout-kinds.ts';
import { type SitePreference } from '../compiler/model/site-preferences.ts';
import type { RunSite } from '../compiler/model/site-preferences.ts';
import type { NodeMap } from '../compiler/types.ts';
import type { DisplayUnions, DisplayUnionMember } from '@semmetree/model/node-model-members';
import { displayNameOf } from '../compiler/model/display-name.ts';
import { admitsDepth, type EdgeArm } from '../compiler/model/render-rules.ts';
import type { LayoutKindsRef } from '../compiler/model/layout-kinds.ts';
import type {
	AddressNodeInput,
	EdgeSiteInput,
	RenderOptionsEmitInput,
	ResolveTestsInput,
	SeatPathInput
} from './inputs/render-options.ts';
import { depthBreakOf, siteKey } from '../dsl/primitives/spacing.ts';
import { DEDENT_TEXT, INDENT_TEXT } from '@semmetree/model/spacing';
import type { SeamAddress, SeparatorSide, SpacingAddress } from '@semmetree/model/spacing';
import { pathOf } from '../compiler/model/site-addresses.ts';
import {
	comparePreferencePaths,
	formatPreferencePath,
	type PreferenceSegment
} from '../dsl/primitives/preference-path.ts';
import { distinctNamer, toScreamingSnakeCase } from '../compiler/model/casing.ts';
import type { KindBoundary } from './boundary-arms.ts';
import { childIndexOf, optionKey, type AddressLeafEntry, type AddressTables, type ChildIndex } from './options.ts';
import { carriageReturnKinds, isLineBreakText, layoutBreakKinds, lineBreakTerminatedKinds, lineTerminatedKinds, triviaWithoutFullForm } from '../compiler/model/trivia.ts';
import { PREFERRED_NEWLINE, indentChars, indentUnitOf, newlineArms } from '../compiler/model/layout-kinds.ts';
import type { JoinFacts } from '@semmetree/model/join-seams';
import { armIdOf, idOf, type IdEntry } from '../compiler/model/render-options-rs.ts';
import type { DocOpening } from './inputs/render-options.ts';

export type SeamStrength = 'Fallback' | 'Cascade' | 'Declared';

export const SEAM_DECLARED: SeamStrength = 'Declared';

export function seamStrength(origin: SeamOrigin | undefined): SeamStrength {
	switch (origin) {
		case 'preference':
		case 'literal-default':
		case 'word-default':
			return SEAM_DECLARED;
		case 'cascade':
			return 'Cascade';
		case 'fallback':
		case undefined:
			return 'Fallback';
		default: {
			const unreachable: never = origin;
			return unreachable;
		}
	}
}

export interface SpacingSite {
	readonly display: string;
	readonly source: string;
	readonly kindId?: number;
	readonly slot: string;
	readonly address: string;
	readonly label: string;
	readonly constName: string;
	readonly fieldIdent: string;
	readonly wireKey: string;
	readonly defaultId: number;
	readonly allowedIds: readonly number[];
	readonly strength: SeamStrength;
	readonly spacing?: SpacingAddress;
	readonly role?: 'separator';
	readonly defaultText?: string;
	readonly seat?: { readonly kind: string; readonly display: string; readonly kindId?: number };
	readonly run?: RunSite;
	readonly path?: readonly PreferenceSegment[];
	readonly edgeArm?: EdgeArm;
	readonly kindEdge?: true;
}

export interface DelimiterSite {
	readonly display: string;
	readonly source: string;
	readonly kindId?: number;
	readonly slot: string;
	readonly constName: string;
	readonly allowed: number;
	readonly defaultBits: number;
}

export interface DepthSites {
	readonly kind: string;
	readonly sites: readonly number[];
}

export interface SitePath {
	readonly path: string;
	readonly segments: readonly PreferenceSegment[];
	readonly site: 'spacing' | 'delimiter';
	readonly index: number;
}

export interface RenderOptionsPlan {
	readonly displayUnions?: DisplayUnions;
	readonly spacingSites: readonly SpacingSite[];
	readonly sitePaths: readonly SitePath[];
	readonly delimiterSites: readonly DelimiterSite[];
	readonly depthSites: readonly DepthSites[];
	readonly indentId: number;
	readonly dedentId: number;
	readonly whitespaceText: readonly { readonly id: number; readonly text: string }[];
	readonly docComments?: readonly DocOpening[];
	readonly lineMayEndAfter?: readonly string[];
	readonly linesEndInBracketsOnly?: boolean;
	readonly kindFlags: readonly { readonly id: number; readonly flags: number }[];
	readonly rootFlanks: readonly SeparatorSide[];
	readonly leafEdges: readonly { readonly id: number; readonly flags: number }[];
	readonly seatWrappers: readonly SeatWrapper[];
	readonly gaps: readonly { readonly bit: number; readonly id: number }[];
	readonly indentChars: readonly string[];
	readonly indent: string;
	readonly newlineArms: readonly string[];
	readonly width?: boolean;
	readonly newline: string;
}

export interface SeatWrapper {
	readonly id: number;
	readonly field?: number;
}

const KIND_ANON = 1;
const KIND_LINE_TERMINATED = 2;
const KIND_LINE_BREAK_TERMINATED = 4;
const KIND_OWN_TEXT = 8;
const KIND_JOINS_NEXT = 16;
const KIND_TERMINATOR_ONLY = 32;
const KIND_LAYOUT_BREAKS = 64;
const KIND_SWALLOWS_CR = 128;
const KIND_KEEPS_TEXT = 256;

const DELIMITER_BITS: Readonly<Record<string, number>> = Object.fromEntries(
	Object.entries(Delimiter).map(([member, bits]) => [`Delimiter.${member}`, bits])
);

function byTuple(a: readonly string[], b: readonly string[]): number {
	for (let i = 0; i < a.length; i++) {
		if (a[i]! < b[i]!) return -1;
		if (a[i]! > b[i]!) return 1;
	}
	return 0;
}

function screaming(s: string): string {
	return toScreamingSnakeCase(s, s);
}

function kindFlagsOf(
	kindEntries: readonly IdEntry[],
	nodeMap: NodeMap,
	joins: JoinFacts
): { readonly id: number; readonly flags: number }[] {
	const flags = new Map<number, number>();
	for (const entry of kindEntries) {
		if (entry.id === undefined) continue;
		const model = modelKindOfEntry(entry, kindEntries);
		const bits =
			(entry.anon === true ? KIND_ANON : 0) |
			(lineTerminatedKinds(nodeMap).has(model) ? KIND_LINE_TERMINATED : 0) |
			(lineBreakTerminatedKinds(nodeMap).has(model) ? KIND_LINE_BREAK_TERMINATED : 0) |
			(joins.joinsNextKinds.has(model) ? KIND_JOINS_NEXT : 0) |
			(terminatorOnlyKinds(nodeMap).has(model) ? KIND_TERMINATOR_ONLY : 0) |
			(layoutBreakKinds(nodeMap).has(model) || (entry.literalText !== undefined && isLineBreakText(nodeMap, entry.literalText)) ? KIND_LAYOUT_BREAKS : 0) |
			(carriageReturnKinds(nodeMap).has(model) ? KIND_SWALLOWS_CR : 0);
		if (bits !== 0) flags.set(entry.id, (flags.get(entry.id) ?? 0) | bits);
	}
	const add = (ids: Iterable<number>, flag: number): void => {
		for (const id of ids) flags.set(id, (flags.get(id) ?? 0) | flag);
	};
	add(ownTextIdsOf(kindEntries, nodeMap), KIND_OWN_TEXT);
	add(triviaWithoutFullForm(nodeMap), KIND_KEEPS_TEXT);
	return [...flags].map(([id, bits]) => ({ id, flags: bits })).sort((a, b) => a.id - b.id);
}

function ownTextIdsOf(kindEntries: readonly IdEntry[], nodeMap: NodeMap): ReadonlySet<number> {
	const own = new Map<number, string>();
	const entered = new Map<number, string>();
	for (const node of nodeMap.nodes.values()) {
		const held = isOwnText(node) ? own : entered;
		for (const id of admittedIdsOf(node, findEntryForKindName(kindEntries, node.kind)?.id, { nodeMap }))
			held.set(id, node.kind);
	}
	for (const [id, kind] of own) {
		const other = entered.get(id);
		if (other === undefined) continue;
		throw emitShapeFailure({
			code: 'own-text-id-shared',
			ownerKind: kind,
			message: `kind id ${id} is read both as '${kind}', which holds its own text, and as '${other}', which a query walk enters, so the kind flag table cannot say whether a node of it is one token`,
			proposal: `alias one of '${kind}' and '${other}' to a name of its own in the grammar`
		});
	}
	return new Set(own.keys());
}

function rootFlanksOf(
	nodeMap: NodeMap,
	tightSides: ReadonlyMap<string, ReadonlySet<SeparatorSide>>
): readonly SeparatorSide[] {
	const root = [...tightSides].find(([kind]) => nodeMap.nodes.get(kind)?.grammarRoot === true);
	return root === undefined ? [] : [...root[1]];
}

function leafEdgesTable(
	kindEntries: readonly IdEntry[],
	nodeMap: NodeMap
): { readonly id: number; readonly flags: number }[] {
	const rows = new Map<number, number>();
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AssembledLeaf)) continue;
		const id = findEntryForKindName(kindEntries, node.kind)?.id;
		const edges = leafEdgesOf(nodeStorage, nodeMap);
		if (id !== undefined && edges !== undefined) rows.set(id, edges.leading | (edges.trailing << 8));
	}
	return [...rows].map(([id, flags]) => ({ id, flags })).sort((a, b) => a.id - b.id);
}

export function planRenderOptions(
	sites: readonly SitePreference[],
	kindEntries: readonly IdEntry[],
	nodeMap: NodeMap,
	joins: JoinFacts,
	whitespaceText: ReadonlyMap<string, string>,
	declaredIndent: string | undefined,
	grammar: string,
	seatWrappers: readonly SeatWrapper[] = [],
	tightSides: ReadonlyMap<string, ReadonlySet<SeparatorSide>> = new Map()
): RenderOptionsPlan {
	const spacing: SpacingSite[] = [];
	const delimiters: DelimiterSite[] = [];
	const delimiterPaths = new Map<DelimiterSite, readonly PreferenceSegment[]>();
	const depthCapable: SpacingSite[] = [];
	const paths = new Map<SpacingSite, readonly PreferenceSegment[]>();
	const siteConstName = distinctNamer();
	const pushSpacing = (row: SpacingSite, site: SitePreference): void => {
		spacing.push(row);
		paths.set(row, pathOf(site, kindEntries, nodeMap));
	};
	for (const site of sites) {
		const display = displayNameOf(site.kind, nodeMap);
		const source = site.kind;
		const stamp = stampOf(nodeMap, source);
		const at = `${display}.${site.slot}`;
		if (site.source === 'delimiter') {
			const allowed = site.arms.reduce((acc, arm) => acc | (DELIMITER_BITS[arm.value] ?? 0), 0);
			const row: DelimiterSite = {
				display,
				source,
				...stamp,
				slot: site.slot,
				constName: `DELIM_${screaming(source)}_${screaming(site.slot)}`,
				allowed,
				defaultBits: DELIMITER_BITS[site.defaultArm] ?? 0
			};
			delimiters.push(row);
			delimiterPaths.set(row, pathOf(site, kindEntries, nodeMap));
			continue;
		}
		if (site.source === 'separator') {
			const defaultArm = site.arms.find((arm) => arm.value === site.defaultArm)?.separatorArm;
			if (defaultArm === undefined)
				throw emitShapeFailure({
					code: 'separator-default-without-text',
					message: `options.rs: ${at} separator default '${site.defaultArm}' has no token text`
				});
			const defaultText = separatorTextOfArm(defaultArm, site.kind, nodeMap);
			pushSpacing(
				{
					display,
					source,
					...stamp,
					slot: site.slot,
					address: site.address,
					label: site.label,
					constName: siteConstName(`SITE_${screaming(source)}_${screaming(site.address)}`),
					fieldIdent: 'separator_kind',
					wireKey: '_separator',
					defaultId: idOf(kindEntries, site.defaultArm, at),
					allowedIds: site.arms.map((arm) => idOf(kindEntries, arm.kind ?? arm.value, at)),
					strength: SEAM_DECLARED,
					role: 'separator',
					defaultText
				},
				site
			);
			continue;
		}
		const allowedIds = site.arms.map((arm) => armIdOf(kindEntries, arm, at));
		const defaultArm = site.arms.find((arm) => arm.value === site.defaultArm);
		if (defaultArm === undefined)
			throw emitShapeFailure({
				code: 'site-default-not-an-arm',
				message: `options.rs: ${at} default '${site.defaultArm}' is not one of its arms`
			});
		const place = site.spacing;
		const field =
			place?.at === 'flank'
				? `${site.slot}_${place.side}`
				: site.seat !== undefined && place?.at === 'seam'
					? siteKey(site.slot, { ...place, token: site.seat.kind })
					: site.address;
		pushSpacing(
			{
				display,
				source,
				...stamp,
				slot: site.slot,
				address: site.address,
				label: site.label,
				constName: siteConstName(`SITE_${screaming(source)}_${screaming(field)}`),
				fieldIdent: field,
				wireKey: `_${field}`,
				defaultId: armIdOf(kindEntries, defaultArm, at),
				allowedIds,
				strength: seamStrength(site.outward && site.origin === 'literal-default' ? 'cascade' : site.origin),
				...(place === undefined ? {} : { spacing: place }),
				...(site.seat === undefined ? {} : { seat: { ...site.seat, ...stampOf(nodeMap, site.seat.kind) } }),
				...(site.run === undefined ? {} : { run: site.run }),
				...(site.path === undefined ? {} : { path: site.path }),
				...(site.edgeArm === undefined ? {} : { edgeArm: site.edgeArm }),
				...(site.kindEdge === undefined ? {} : { kindEdge: site.kindEdge })
			},
			site
		);
		if (admitsDepth({ arms: site.arms.map((arm) => arm.value) })) depthCapable.push(spacing[spacing.length - 1]!);
	}
	spacing.sort((a, b) => comparePreferencePaths(paths.get(a)!, paths.get(b)!));
	delimiters.sort((a, b) => byTuple([a.display, a.slot], [b.display, b.slot]));
	const depthSites = new Map<string, number[]>();
	for (const s of depthCapable) depthSites.set(s.display, [...(depthSites.get(s.display) ?? []), spacing.indexOf(s)]);
	const depth = depthDeclarationsOf(nodeMap);
	const depthId = (text: string, members: readonly string[]): number => {
		const marker = [...whitespaceText].find(([, t]) => t === text)?.[0];
		const declared = new Map<number, string>();
		for (const kind of [...(marker === undefined ? [] : [marker]), ...members]) {
			const id = idOf(kindEntries, kind, 'renderAs');
			if (!declared.has(id)) declared.set(id, kind);
		}
		if (declared.size > 1) {
			const named = [...declared].map(([id, kind]) => `${kind} (kind ${id})`);
			throw emitShapeFailure({
				code: 'depth-move-declared-twice',
				ownerKind: [...declared.values()][0],
				message: `options.rs: ${named.join(', ')} each declare the depth move ${JSON.stringify(text)}, and the whitespace table holds one kind for it`,
				proposal: `Declare the depth move once: as one whitespace marker or as one depth member, among ${named.join(', ')}.`
			});
		}
		return [...declared.keys()][0] ?? 0;
	};
	return {
		displayUnions: nodeMap.displayUnions,
		spacingSites: spacing,
		sitePaths: [
			...spacing.map((site, index) => ({ path: paths.get(site)!, site: 'spacing' as const, index })),
			...delimiters.map((site, index) => ({ path: delimiterPaths.get(site)!, site: 'delimiter' as const, index }))
		]
			.sort((a, b) => comparePreferencePaths(a.path, b.path))
			.map(({ path, site, index }) => ({ path: formatPreferencePath(path), segments: path, site, index })),
		delimiterSites: delimiters,
		depthSites: [...depthSites].map(([kind, sites]) => ({ kind, sites })).sort((a, b) => byTuple([a.kind], [b.kind])),
		indentId: depthId(INDENT_TEXT, depth.indent),
		dedentId: depthId(DEDENT_TEXT, depth.dedent),
		whitespaceText: [...whitespaceText]
			.map(([kind, text]) => ({ id: idOf(kindEntries, kind, 'renderAs'), text }))
			.sort((a, b) => a.id - b.id),
		kindFlags: kindFlagsOf(kindEntries, nodeMap, joins),
		rootFlanks: rootFlanksOf(nodeMap, tightSides),
		leafEdges: leafEdgesTable(kindEntries, nodeMap),
		seatWrappers: [...seatWrappers].sort((a, b) => a.id - b.id),
		gaps: [...whitespaceText.keys()]
			.flatMap((kind) => {
				const bit = LAYOUT_KIND_BITS[`_${kind}`];
				return bit === undefined ? [] : [{ bit, id: idOf(kindEntries, kind, 'renderAs') }];
			})
			.sort((a, b) => a.bit - b.bit),
		indentChars: indentChars(nodeMap),
		indent: indentUnitOf(nodeMap, declaredIndent, grammar),
		newlineArms: newlineArms(nodeMap),
		newline: PREFERRED_NEWLINE
	};
}

interface SiteLevel {
	readonly storage: string;
	readonly display: string;
	readonly kindId: number | undefined;
	readonly union: readonly DisplayUnionMember[];
}
type IndexedSite = SitePath & {
	readonly admission?: string;
	readonly arms?: string;
	readonly levels?: readonly [SiteLevel, SiteLevel | undefined];
};
type SiteIndex = ReadonlyMap<string, readonly IndexedSite[]>;

function siteIndexOf(plan: RenderOptionsPlan): SiteIndex {
	const index = new Map<string, IndexedSite[]>();
	const levelOf = (storage: string, display: string, kindId: number | undefined): SiteLevel => ({
		storage,
		display,
		kindId,
		union: plan.displayUnions?.get(display) ?? []
	});
	for (const p of plan.sitePaths) {
		const spacing = p.site === 'spacing' ? plan.spacingSites[p.index] : undefined;
		const delimiter = p.site === 'delimiter' ? plan.delimiterSites[p.index] : undefined;
		const indexed: IndexedSite =
			spacing !== undefined
				? {
						...p,
						admission: JSON.stringify([p.site, spacing.slot, spacing.label, spacing.defaultId, spacing.allowedIds]),
						arms: JSON.stringify([p.site, spacing.defaultId, spacing.allowedIds]),
						levels: [
							levelOf(spacing.source, spacing.display, spacing.kindId),
							spacing.seat === undefined
								? undefined
								: levelOf(spacing.seat.kind, spacing.seat.display, spacing.seat.kindId)
						]
					}
				: delimiter !== undefined
					? {
							...p,
							admission: JSON.stringify([p.site, delimiter.slot, delimiter.allowed, delimiter.defaultBits]),
							arms: JSON.stringify([p.site, delimiter.allowed, delimiter.defaultBits]),
							levels: [levelOf(delimiter.source, delimiter.display, delimiter.kindId), undefined]
						}
					: p;
		const key = formatPreferencePath(p.segments);
		const bucket = index.get(key);
		if (bucket === undefined) index.set(key, [indexed]);
		else bucket.push(indexed);
	}
	return index;
}

function levelHolds(levels: readonly (SiteLevel | undefined)[]): boolean {
	const [head] = levels;
	if (levels.every((level) => level?.storage === head?.storage)) return true;
	return levels.every(
		(level) =>
			level !== undefined &&
			level.display === head?.display &&
			level.kindId !== undefined &&
			level.union.some((member) => !member.literal && member.storage === level.storage)
	);
}

function isAliasSiteFamily(sites: readonly IndexedSite[]): boolean {
	const admission = sites[0]?.admission;
	return (
		admission !== undefined &&
		sites.every((site) => site.admission === admission) &&
		levelHolds(sites.map((site) => site.levels?.[0])) &&
		levelHolds(sites.map((site) => site.levels?.[1])) &&
		new Set(sites.map((site) => site.levels?.map((level) => level?.kindId).join(' '))).size === sites.length
	);
}

function isSameLevelSiteFamily(sites: readonly IndexedSite[]): boolean {
	const levelKey = (site: IndexedSite) =>
		JSON.stringify(site.levels?.map((level) => level && [level.storage, level.display, level.kindId]));
	const [head] = sites;
	return (
		head?.arms !== undefined && sites.every((site) => site.arms === head.arms && levelKey(site) === levelKey(head))
	);
}

function siteRefsOf(leaf: AddressLeafEntry, siteIndex: SiteIndex): SitePath[] {
	const refs = leaf.canonical.flatMap((segments) => {
		const bucket = siteIndex.get(formatPreferencePath(segments)) ?? [];
		if (bucket.length !== 1 && (bucket.length === 0 || !(isSameLevelSiteFamily(bucket) || isAliasSiteFamily(bucket)))) {
			throw emitShapeFailure({
				code: 'option-address-sites',
				message: `options.rs: address '${leaf.path}' names '${formatPreferencePath(segments)}', which is ${bucket.length === 0 ? 'no site' : `${bucket.length} sites`}: ${JSON.stringify(bucket.map(({ site, levels }) => ({ site, levels: levels?.map((level) => level && { storage: level.storage, display: level.display, kindId: level.kindId }) })))}`
			});
		}
		return bucket;
	});
	if (new Set(refs.map((r) => r.site)).size > 1)
		throw emitShapeFailure({
			code: 'option-address-sites',
			message: `options.rs: address '${leaf.path}' mixes spacing and delimiter sites`
		});
	return refs;
}

function siteConstOf(ref: SitePath, plan: RenderOptionsPlan): string {
	return ref.site === 'spacing' ? plan.spacingSites[ref.index]!.constName : plan.delimiterSites[ref.index]!.constName;
}

function addressNodesOf(
	prefix: readonly PreferenceSegment[],
	plan: RenderOptionsPlan,
	childIndex: ChildIndex,
	siteIndex: SiteIndex
): AddressNodeInput[] {
	return (childIndex.get(formatPreferencePath(prefix)) ?? []).map((child): AddressNodeInput => {
		if (child.branch !== undefined) {
			const segments = child.branch.segments;
			return {
				kind: 'branch',
				key: child.key,
				path: formatPreferencePath(segments),
				children: addressNodesOf(segments, plan, childIndex, siteIndex)
			};
		}
		const refs = siteRefsOf(child.leaf!, siteIndex);
		return {
			kind: refs[0]!.site === 'spacing' ? 'Spacing' : 'Delimiter',
			key: child.key,
			sites: refs.map((ref) => ({ constName: siteConstOf(ref, plan), path: ref.path }))
		};
	});
}

interface SmokeLeaf {
	readonly keys: readonly string[];
	readonly refs: readonly SitePath[];
}

function smokeLeavesOf(
	addresses: AddressTables,
	siteIndex: SiteIndex,
	kindEntries: readonly KindEntryLike[]
): SmokeLeaf[] {
	return addresses.leaves.map((leaf) => ({
		keys: leaf.segments.map((segment) => optionKey(segment, kindEntries)),
		refs: siteRefsOf(leaf, siteIndex)
	}));
}

function jsonAt(keys: readonly string[], value: unknown): string {
	return JSON.stringify(keys.reduceRight<unknown>((inner, key) => ({ [key]: inner }), value));
}

function admittedEverywhere(leaf: SmokeLeaf, plan: RenderOptionsPlan): number | undefined {
	if (leaf.refs[0]!.site !== 'spacing') return undefined;
	const sites = leaf.refs.map((ref) => plan.spacingSites[ref.index]!);
	return sites[0]!.allowedIds.find(
		(id) => sites.every((s) => s.allowedIds.includes(id)) && sites.some((s) => s.defaultId !== id)
	);
}

function resolveTestsOf(
	plan: RenderOptionsPlan,
	addresses: AddressTables,
	siteIndex: SiteIndex,
	kindEntries: readonly KindEntryLike[]
): ResolveTestsInput {
	const leaves = smokeLeavesOf(addresses, siteIndex, kindEntries);
	const branch = addresses.branches[0];
	const differing = leaves.find((leaf) => admittedEverywhere(leaf, plan) !== undefined);
	const refused = leaves.find((leaf) => leaf.refs[0]!.site === 'spacing');
	const unbalanced = plan.indentId === 0 ? undefined : unbalancedLeafOf(leaves, plan);
	const branchTest = () => ({
		json: jsonAt(
			branch!.segments.map((segment) => optionKey(segment, kindEntries)),
			{ no_such_address: 1 }
		),
		error: `options: ${formatPreferencePath(branch!.segments)}/no_such_address names no site`
	});
	const differingTest = () => {
		const value = admittedEverywhere(differing!, plan)!;
		return {
			json: jsonAt(differing!.keys, value),
			consts: differing!.refs.map((ref) => siteConstOf(ref, plan)),
			value
		};
	};
	const refusedTest = () => {
		const site = plan.spacingSites[refused!.refs[0]!.index]!;
		return {
			json: jsonAt(refused!.keys, UNCATALOGUED_KIND_ID),
			error: `options: ${refused!.refs[0]!.path} does not admit kind id ${UNCATALOGUED_KIND_ID} (allowed: [${site.allowedIds.join(', ')}])`
		};
	};
	return {
		...(branch === undefined ? {} : { branch: branchTest() }),
		...(differing === undefined ? {} : { differing: differingTest() }),
		...(refused === undefined ? {} : { refused: refusedTest() }),
		...(unbalanced === undefined
			? {}
			: {
					unbalanced: {
						json: jsonAt(unbalanced.leaf.keys, plan.indentId),
						error: `options: ${unbalanced.kind} opens an indent it never dedents`
					}
				})
	};
}

function unbalancedLeafOf(
	leaves: readonly SmokeLeaf[],
	plan: RenderOptionsPlan
): { leaf: SmokeLeaf; kind: string } | undefined {
	for (const leaf of leaves) {
		if (leaf.refs.length !== 1 || leaf.refs[0]!.site !== 'spacing') continue;
		const index = leaf.refs[0]!.index;
		const depth = plan.depthSites.find((d) => d.sites.includes(index));
		if (depth === undefined || !plan.spacingSites[index]!.allowedIds.includes(plan.indentId)) continue;
		const others = depth.sites.filter((s) => s !== index).map((s) => plan.spacingSites[s]!.defaultId);
		if (others.every((id) => id !== plan.indentId && id !== plan.dedentId)) return { leaf, kind: depth.kind };
	}
	return undefined;
}

export interface EdgeArmRow {
	readonly arm: number;
	readonly site: number;
}

export interface EdgeSiteRow {
	readonly kind: number;
	readonly before?: number;
	readonly after?: number;
	readonly beforeArms: readonly EdgeArmRow[];
	readonly afterArms: readonly EdgeArmRow[];
}

export interface SeatTable {
	readonly name: string;
	readonly rows: readonly { readonly kindId: number; readonly site: number }[];
}

export function seatTableName(kind: string, slot: string): string {
	return `SEATS_${screaming(kind)}_${screaming(slot)}`;
}

export function seatEdgeSide(site: SpacingSite): SeparatorSide {
	const { seat, spacing } = site;
	if (seat === undefined || spacing?.at !== 'seam' || spacing.token !== seat.display) {
		throw emitShapeFailure({
			code: 'seated-site-edge-mismatch',
			message: `seated site '${site.address}' writes '${site.label}', which is not the seated kind's edge`
		});
	}
	return spacing.side;
}

export function seatedTableNames(plan: RenderOptionsPlan): ReadonlySet<string> {
	return new Set(
		plan.spacingSites.filter((site) => site.seat !== undefined).map((site) => seatTableName(site.source, site.slot))
	);
}

export function seatTablesOf(plan: RenderOptionsPlan): SeatTable[] {
	const bySlot = new Map<string, { name: string; rows: Map<number, number> }>();
	plan.spacingSites.forEach((site, index) => {
		if (site.seat === undefined) return;
		if (seatEdgeSide(site) !== 'after') {
			throw emitShapeFailure({
				code: 'seated-site-edge-mismatch',
				message: `seated site '${site.address}' fills the element's before edge; a sibling gap is the element's after edge`
			});
		}
		const id = site.seat.kindId;
		if (id === undefined)
			throw new Error(`seated site '${site.address}' seats '${site.seat.kind}', which has no kind id`);
		const name = seatTableName(site.source, site.slot);
		const table = bySlot.get(name) ?? { name, rows: new Map<number, number>() };
		if (table.rows.has(id)) throw new Error(`${name} seats kind id ${id} twice (at '${site.address}')`);
		table.rows.set(id, index);
		bySlot.set(name, table);
	});
	return [...bySlot.values()].map(({ name, rows }) => ({
		name,
		rows: [...rows.entries()].sort(([a], [b]) => a - b).map(([kindId, site]) => ({ kindId, site }))
	}));
}

export interface RunTable {
	readonly name: string;
	readonly anyName: string;
	readonly rows: readonly { readonly seat: number; readonly run: number }[];
	readonly any?: number;
}

export function runTableNames(kind: string, slot: string): Pick<RunTable, 'name' | 'anyName'> {
	const owner = `${screaming(kind)}_${screaming(slot)}`;
	return { name: `RUNS_${owner}`, anyName: `RUN_ANY_${owner}` };
}

export function runTablesOf(plan: RenderOptionsPlan): RunTable[] {
	const bySlot = new Map<
		string,
		{ name: string; anyName: string; rows: { seat: number; run: number }[]; any?: number }
	>();
	plan.spacingSites.forEach((site, index) => {
		if (site.run === undefined) return;
		const names = runTableNames(site.source, site.slot);
		const table = bySlot.get(names.name) ?? { ...names, rows: [] };
		bySlot.set(names.name, table);
		const ending = site.run.seat?.kind;
		if (ending === undefined) {
			table.any = index;
			return;
		}
		const seat = plan.spacingSites.findIndex(
			(other) => other.source === site.source && other.slot === site.slot && other.seat?.kind === ending
		);
		if (seat < 0)
			throw new Error(`run site '${site.address}' of '${site.source}' ends '${ending}', which has no seat there`);
		table.rows.push({ seat, run: index });
	});
	return [...bySlot.values()];
}

function separatorSitesOf(plan: RenderOptionsPlan): Map<number, number> {
	const rows = new Map<number, number>();
	plan.spacingSites.forEach((site, index) => {
		if (site.role !== 'separator') return;
		if (site.kindId === undefined)
			throw new Error(`separator site '${site.address}' of '${site.source}' has no kind id`);
		if (rows.has(site.kindId)) throw new Error(`${site.source} has two separator sites`);
		rows.set(site.kindId, index);
	});
	return rows;
}

export function carriesPerNodeValue(site: SpacingSite): boolean {
	return site.role === 'separator' || site.spacing?.at === 'separator';
}

function seamOf(site: SpacingSite): SeamAddress {
	if (site.spacing?.at !== 'seam')
		throw emitShapeFailure({
			code: 'site-not-a-seam',
			message: `options.rs: site '${site.address}' of '${site.source}' is not a seam`
		});
	return site.spacing;
}

export function isKindEdge(site: SpacingSite): boolean {
	return site.kindEdge === true;
}

function stampOf(nodeMap: NodeMap, kind: string): { readonly kindId?: number } {
	const kindId = nodeMap.nodes.get(kind)?.kindId;
	return kindId === undefined ? {} : { kindId };
}

export function edgeSitesOf(plan: RenderOptionsPlan): EdgeSiteRow[] {
	const byKind = new Map<
		number,
		{ before?: number; after?: number; beforeArms: EdgeArmRow[]; afterArms: EdgeArmRow[] }
	>();
	const ambiguous = new Set<number>();
	const rowOf = (id: number) => {
		const row = byKind.get(id) ?? { beforeArms: [], afterArms: [] };
		byKind.set(id, row);
		return row;
	};
	plan.spacingSites.forEach((row, site) => {
		if (!isKindEdge(row)) return;
		const seam = seamOf(row);
		const id = row.kindId;
		if (id === undefined) return;
		const edges = rowOf(id);
		if (edges[seam.side] !== undefined) ambiguous.add(id);
		edges[seam.side] = site;
	});
	plan.spacingSites.forEach((row, site) => {
		if (row.edgeArm === undefined) return;
		const id = row.kindId;
		const arm = row.edgeArm.kindId;
		const seam = seamOf(row);
		if (id === undefined || arm === undefined) {
			throw emitShapeFailure({
				code: 'kind-id-literal-not-in-parser',
				ownerKind: row.source,
				message: `edge arm site '${row.address}' of '${row.source}' names '${seam.token}', which has no kind id`,
				details: { site: row.address, token: seam.token }
			});
		}
		rowOf(id)[seam.side === 'before' ? 'beforeArms' : 'afterArms'].push({ arm, site });
	});
	return [...byKind.entries()]
		.filter(([id]) => !ambiguous.has(id))
		.sort(([a], [b]) => a - b)
		.map(([kind, edges]) => ({ kind, ...edges }));
}

const UNCATALOGUED_KIND_ID = ERROR_KIND_ID - 1;

function denseWidth(name: string, ids: Iterable<number>): number {
	const top = Math.max(-1, ...ids);
	if (top >= ERROR_KIND_ID)
		throw new Error(`options.rs: ${name} keys a row by ${ERROR_KIND_NAME}'s id ${ERROR_KIND_ID}`);
	return top + 1;
}

function fitsId(type: 'SiteId' | 'FlankId' | 'EdgeRow' | 'FieldId', id: number): number {
	if (id > 0xffff) throw new Error(`options.rs: ${type} ${id} does not fit a u16`);
	return id;
}

function denseOf<V>(name: string, entries: ReadonlyMap<number, V>): (V | null)[] {
	return Array.from({ length: denseWidth(name, entries.keys()) }, (_, id) => entries.get(id) ?? null);
}

function denseFlagsOf(name: string, rows: readonly { readonly id: number; readonly flags: number }[]): number[] {
	return denseOf(name, new Map(rows.map((row) => [row.id, row.flags]))).map((flags) => flags ?? 0);
}

export function renderOptionsInput(
	plan: RenderOptionsPlan,
	addresses: AddressTables,
	kindEntries: readonly IdEntry[],
	boundaries: readonly KindBoundary[] = [],
	tokenSeams: ReadonlyMap<number, LayoutKindsRef> = new Map(),
	displays: ReadonlyMap<number, number> = new Map()
): RenderOptionsEmitInput {
	const siteIndex = siteIndexOf(plan);
	plan.spacingSites.forEach((_, i) => fitsId('SiteId', i));
	plan.delimiterSites.forEach((_, i) => fitsId('FlankId', i));
	const own = new Map(edgeSitesOf(plan).map((row) => [row.kind, row]));
	const sited = new Map([
		...[...displays].flatMap(([display, shown]) => {
			const row = own.get(shown);
			return row === undefined ? [] : [[display, row] as const];
		}),
		...own
	]);
	const bounded = new Map(boundaries.map((row) => [row.kind, row]));
	const kinds = [...new Set([...sited.keys(), ...bounded.keys()])].sort((a, b) => a - b);
	const edgeSites = kinds.map((kind): EdgeSiteInput => {
		const site = sited.get(kind);
		const bounds = bounded.get(kind);
		return {
			...(site?.before === undefined ? {} : { before: fitsId('SiteId', site.before) }),
			...(site?.after === undefined ? {} : { after: fitsId('SiteId', site.after) }),
			beforeArms: site?.beforeArms ?? [],
			afterArms: site?.afterArms ?? [],
			beforeBounds: bounds?.before ?? [],
			afterBounds: bounds?.after ?? []
		};
	});
	return {
		spacingSites: plan.spacingSites.map(({ constName, display, address, label, allowedIds, defaultId, strength }) => ({
			constName,
			display,
			address,
			label,
			allowedIds,
			defaultId,
			strength
		})),
		delimiterSites: plan.delimiterSites.map(({ constName, display, slot, allowed, defaultBits }) => ({
			constName,
			display,
			key: `${slot}_delimiter`,
			allowed,
			defaultBits
		})),
		edgeSites,
		edgeRows: denseOf('EDGE_ROWS', new Map(kinds.map((kind, row) => [kind, fitsId('EdgeRow', row)]))),
		docComments: plan.docComments ?? [],
		lineMayEndAfter: plan.lineMayEndAfter ?? [],
		linesEndInBracketsOnly: plan.linesEndInBracketsOnly ?? false,
		kindFlags: denseFlagsOf('KIND_FLAGS', plan.kindFlags),
		leafEdges: denseFlagsOf('LEAF_EDGES', plan.leafEdges),
		indentId: plan.indentId,
		dedentId: plan.dedentId,
		depthSites: plan.depthSites.map((d) => ({ kind: d.kind, sites: d.sites.map((site) => fitsId('SiteId', site)) })),
		whitespace: plan.whitespaceText.map((w) => ({ id: w.id, text: depthBreakOf(w.text) })),
		gaps: plan.gaps,
		seatTables: seatTablesOf(plan).map((table) => ({
			name: table.name,
			cells: denseOf(table.name, new Map(table.rows.map((row) => [row.kindId, fitsId('SiteId', row.site)])))
		})),
		runTables: runTablesOf(plan),
		seatWrappers: denseOf(
			'SEAT_WRAPPERS',
			new Map(
				plan.seatWrappers.map((row): [number, SeatPathInput] => [
					row.id,
					row.field === undefined ? { via: 'content' } : { via: 'field', field: fitsId('FieldId', row.field) }
				])
			)
		),
		separatorSites: denseOf('SEPARATOR_SITES', separatorSitesOf(plan)),
		tokenSeams: denseOf('TOKEN_SEAMS', tokenSeams),
		newline: plan.newline,
		indent: plan.indent,
		indentChars: plan.indentChars.join(''),
		newlineArms: plan.newlineArms,
		width: plan.width === true,
		addresses: addressNodesOf([], plan, childIndexOf(addresses, kindEntries), siteIndex),
		tests: resolveTestsOf(plan, addresses, siteIndex, kindEntries)
	};
}
