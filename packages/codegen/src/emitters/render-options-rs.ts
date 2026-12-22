import type { SeamOrigin } from '@sittir/model/rule';
import { emitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { ERROR_KIND_ID, ERROR_KIND_NAME } from '@sittir/model/error-kind';
import type { KindEntryLike } from '@sittir/model/symbol-table';
import { rustStringLiteral as q } from '../util/string-literal.ts';
import { findEntryForKindName, modelKindOfEntry } from '@sittir/model/symbol-table';
import { Delimiter } from '@sittir/model/delimiter';
import { AssembledLeaf, admittedIdsOf, separatorTextOfArm, storageNodeOf } from '../compiler/model/node-map.ts';
import { isOwnText } from '../compiler/model/interior.ts';
import { depthDeclarationsOf, LAYOUT_KIND_BITS, leafEdgesOf, terminatorOnlyKinds } from '../compiler/model/layout-kinds.ts';
import {
	type SitePreference
} from '../compiler/model/site-preferences.ts';
import type { RunSite } from '../compiler/model/site-preferences.ts';
import type { NodeMap } from '../compiler/types.ts';
import type { DisplayUnions, DisplayUnionMember } from '@sittir/model/node-model-members';
import { displayNameOf } from '../compiler/model/display-name.ts';
import { admitsDepth, type EdgeArm } from '../compiler/model/render-rules.ts';
import { depthBreakOf, siteKey } from '../dsl/primitives/spacing.ts';
import { DEDENT_TEXT, INDENT_TEXT } from '@sittir/model/spacing';
import type { SeamAddress, SeparatorSide, SpacingAddress } from '@sittir/model/spacing';
import { pathOf } from '../compiler/model/site-addresses.ts';
import { comparePreferencePaths, formatPreferencePath, type PreferenceSegment } from '../dsl/primitives/preference-path.ts';
import { distinctNamer, toScreamingSnakeCase } from '../compiler/model/casing.ts';
import type { BoundaryArm, BoundaryMark, KindBoundary } from './boundary-arms.ts';
import { childIndexOf, optionKey, type AddressLeafEntry, type AddressTables, type ChildIndex } from './options.ts';
import { lineBreakTerminatedKinds, lineTerminatedKinds } from '../compiler/model/trivia.ts';
import { PREFERRED_NEWLINE, indentChars, indentUnitOf, newlineArms } from '../compiler/model/layout-kinds.ts';
import type { JoinFacts } from '@sittir/model/join-seams';
import { armIdOf, idOf, type IdEntry } from '../compiler/model/render-options-rs.ts';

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

function kindFlagsOf(kindEntries: readonly IdEntry[], nodeMap: NodeMap, joins: JoinFacts): { readonly id: number; readonly flags: number }[] {
	const flags = new Map<number, number>();
	for (const entry of kindEntries) {
		if (entry.id === undefined) continue;
		const model = modelKindOfEntry(entry, kindEntries);
		const bits =
			(entry.anon === true ? KIND_ANON : 0) |
			(lineTerminatedKinds(nodeMap).has(model) ? KIND_LINE_TERMINATED : 0) |
			(lineBreakTerminatedKinds(nodeMap).has(model) ? KIND_LINE_BREAK_TERMINATED : 0) |
			(joins.joinsNextKinds.has(model) ? KIND_JOINS_NEXT : 0) |
			(terminatorOnlyKinds(nodeMap).has(model) ? KIND_TERMINATOR_ONLY : 0);
		if (bits !== 0) flags.set(entry.id, (flags.get(entry.id) ?? 0) | bits);
	}
	for (const id of ownTextIdsOf(kindEntries, nodeMap)) flags.set(id, (flags.get(id) ?? 0) | KIND_OWN_TEXT);
	return [...flags].map(([id, bits]) => ({ id, flags: bits })).sort((a, b) => a.id - b.id);
}

function ownTextIdsOf(kindEntries: readonly IdEntry[], nodeMap: NodeMap): ReadonlySet<number> {
	const own = new Map<number, string>();
	const entered = new Map<number, string>();
	for (const node of nodeMap.nodes.values()) {
		const held = isOwnText(node) ? own : entered;
		for (const id of admittedIdsOf(node, findEntryForKindName(kindEntries, node.kind)?.id, { nodeMap })) held.set(id, node.kind);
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

function rootFlanksOf(nodeMap: NodeMap, tightSides: ReadonlyMap<string, ReadonlySet<SeparatorSide>>): readonly SeparatorSide[] {
	const root = [...tightSides].find(([kind]) => nodeMap.nodes.get(kind)?.grammarRoot === true);
	return root === undefined ? [] : [...root[1]];
}

function leafEdgesTable(kindEntries: readonly IdEntry[], nodeMap: NodeMap): { readonly id: number; readonly flags: number }[] {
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
			const row: DelimiterSite = { display, source, ...stamp, slot: site.slot, constName: `DELIM_${screaming(source)}_${screaming(site.slot)}`, allowed, defaultBits: DELIMITER_BITS[site.defaultArm] ?? 0 };
			delimiters.push(row);
			delimiterPaths.set(row, pathOf(site, kindEntries, nodeMap));
			continue;
		}
		if (site.source === 'separator') {
			const defaultArm = site.arms.find((arm) => arm.value === site.defaultArm)?.separatorArm;
			if (defaultArm === undefined) throw emitShapeFailure({ code: 'separator-default-without-text', message: `options.rs: ${at} separator default '${site.defaultArm}' has no token text` });
			const defaultText = separatorTextOfArm(defaultArm, site.kind, nodeMap);
			pushSpacing({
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
			}, site);
			continue;
		}
		const allowedIds = site.arms.map((arm) => armIdOf(kindEntries, arm, at));
		const defaultArm = site.arms.find((arm) => arm.value === site.defaultArm);
		if (defaultArm === undefined) throw emitShapeFailure({ code: 'site-default-not-an-arm', message: `options.rs: ${at} default '${site.defaultArm}' is not one of its arms` });
		const place = site.spacing;
		const field =
			place?.at === 'flank'
				? `${site.slot}_${place.side}`
				: site.seat !== undefined && place?.at === 'seam'
					? siteKey(site.slot, { ...place, token: site.seat.kind })
					: site.address;
		pushSpacing({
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
		}, site);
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
type IndexedSite = SitePath & { readonly admission?: string; readonly arms?: string; readonly levels?: readonly [SiteLevel, SiteLevel | undefined] };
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
							spacing.seat === undefined ? undefined : levelOf(spacing.seat.kind, spacing.seat.display, spacing.seat.kindId)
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
	const levelKey = (site: IndexedSite) => JSON.stringify(site.levels?.map((level) => level && [level.storage, level.display, level.kindId]));
	const [head] = sites;
	return head?.arms !== undefined && sites.every((site) => site.arms === head.arms && levelKey(site) === levelKey(head));
}

function siteRefsOf(leaf: AddressLeafEntry, siteIndex: SiteIndex): SitePath[] {
	const refs = leaf.canonical.flatMap((segments) => {
		const bucket = siteIndex.get(formatPreferencePath(segments)) ?? [];
		if (bucket.length !== 1 && (bucket.length === 0 || !(isSameLevelSiteFamily(bucket) || isAliasSiteFamily(bucket)))) {
			throw emitShapeFailure({ code: 'option-address-sites', message: 
				`options.rs: address '${leaf.path}' names '${formatPreferencePath(segments)}', which is ${bucket.length === 0 ? 'no site' : `${bucket.length} sites`}: ${JSON.stringify(bucket.map(({ site, levels }) => ({ site, levels: levels?.map((level) => level && { storage: level.storage, display: level.display, kindId: level.kindId }) })))}`
			 });
		}
		return bucket;
	});
	if (new Set(refs.map((r) => r.site)).size > 1) throw emitShapeFailure({ code: 'option-address-sites', message: `options.rs: address '${leaf.path}' mixes spacing and delimiter sites` });
	return refs;
}

function siteConstOf(ref: SitePath, plan: RenderOptionsPlan): string {
	return ref.site === 'spacing' ? plan.spacingSites[ref.index]!.constName : plan.delimiterSites[ref.index]!.constName;
}

function emitAddressLevel(prefix: readonly PreferenceSegment[], indent: string, plan: RenderOptionsPlan, childIndex: ChildIndex, siteIndex: SiteIndex): string[] {
	return (childIndex.get(formatPreferencePath(prefix)) ?? []).flatMap((child) => {
		if (child.branch !== undefined) {
			const segments = child.branch.segments;
			return [
				`${indent}::sittir_core::options::AddressNode::Branch { key: ${q(child.key)}, path: ${q(formatPreferencePath(segments))}, children: &[`,
				...emitAddressLevel(segments, `${indent}    `, plan, childIndex, siteIndex),
				`${indent}] },`
			];
		}
		const refs = siteRefsOf(child.leaf!, siteIndex);
		const variant = refs[0]!.site === 'spacing' ? 'Spacing' : 'Delimiter';
		const sites = refs.map((ref) => `::sittir_core::options::SiteRef { site: ${siteConstOf(ref, plan)}, path: ${q(ref.path)} }`).join(', ');
		return [`${indent}::sittir_core::options::AddressNode::${variant} { key: ${q(child.key)}, sites: &[${sites}] },`];
	});
}

function emitAddressTrie(plan: RenderOptionsPlan, addresses: AddressTables, siteIndex: SiteIndex, kindEntries: readonly KindEntryLike[]): string[] {
	const childIndex = childIndexOf(addresses, kindEntries);
	return [
		'pub static ADDRESSES: &[::sittir_core::options::AddressNode] = &[',
		...emitAddressLevel([], '    ', plan, childIndex, siteIndex),
		'];',
		''
	];
}

interface SmokeLeaf {
	readonly keys: readonly string[];
	readonly refs: readonly SitePath[];
}

function smokeLeavesOf(addresses: AddressTables, siteIndex: SiteIndex, kindEntries: readonly KindEntryLike[]): SmokeLeaf[] {
	return addresses.leaves.map((leaf) => ({ keys: leaf.segments.map((segment) => optionKey(segment, kindEntries)), refs: siteRefsOf(leaf, siteIndex) }));
}

function jsonAt(keys: readonly string[], value: unknown): string {
	return JSON.stringify(keys.reduceRight<unknown>((inner, key) => ({ [key]: inner }), value));
}

function admittedEverywhere(leaf: SmokeLeaf, plan: RenderOptionsPlan): number | undefined {
	if (leaf.refs[0]!.site !== 'spacing') return undefined;
	const sites = leaf.refs.map((ref) => plan.spacingSites[ref.index]!);
	return sites[0]!.allowedIds.find((id) => sites.every((s) => s.allowedIds.includes(id)) && sites.some((s) => s.defaultId !== id));
}

function resolveTests(plan: RenderOptionsPlan, addresses: AddressTables, siteIndex: SiteIndex, kindEntries: readonly KindEntryLike[]): string[] {
	const leaves = smokeLeavesOf(addresses, siteIndex, kindEntries);
	const L: string[] = [
		'#[cfg(test)]',
		'mod resolve_tests {',
		'    use super::*;',
		'',
		'    fn resolve(json: &str) -> Result<ResolvedOptions, String> {',
		'        let ::serde_json::Value::Object(obj) = ::serde_json::from_str(json).unwrap() else { unreachable!() };',
		'        Options::read(&obj)?.resolve(&defaults())',
		'    }',
		'',
		'    #[test]',
		'    fn no_options_leaves_the_defaults() {',
		'        assert_eq!(resolve("{}"), Ok(defaults()));',
		'    }',
		'',
		'    #[test]',
		'    fn an_unknown_key_is_refused() {',
		'        assert_eq!(resolve(r#"{"no_such_address":1}"#), Err("options: unknown key no_such_address".to_string()));',
		'    }'
	];
	const branch = addresses.branches[0];
	if (branch !== undefined) {
		const keys = branch.segments.map((segment) => optionKey(segment, kindEntries));
		L.push(
			'',
			'    #[test]',
			'    fn an_unknown_key_beneath_a_branch_names_the_branch() {',
			`        assert_eq!(resolve(${q(jsonAt(keys, { no_such_address: 1 }))}), Err(${q(`options: ${formatPreferencePath(branch.segments)}/no_such_address names no site`)}.to_string()));`,
			'    }'
		);
	}
	const differing = leaves.find((leaf) => admittedEverywhere(leaf, plan) !== undefined);
	if (differing !== undefined) {
		const value = admittedEverywhere(differing, plan)!;
		const consts = differing.refs.map((ref) => siteConstOf(ref, plan));
		L.push(
			'',
			'    #[test]',
			'    fn a_differing_admitted_value_changes_only_its_own_sites() {',
			`        let table = resolve(${q(jsonAt(differing.keys, value))}).unwrap();`,
			'        let expected = defaults();',
			`        let named = [${consts.join(', ')}];`,
			'        for i in 0..table.spacing.len() {',
			`            assert_eq!(table.spacing[i].arm, if named.iter().any(|site| site.index() == i) { KindId(${value}) } else { expected.spacing[i].arm });`,
			'        }',
			'        assert_eq!(table.delimiter, expected.delimiter);',
			'        assert_eq!(table.indent, expected.indent);',
			'    }'
		);
	}
	const refused = leaves.find((leaf) => leaf.refs[0]!.site === 'spacing');
	if (refused !== undefined) {
		const site = plan.spacingSites[refused.refs[0]!.index]!;
		L.push(
			'',
			'    #[test]',
			'    fn a_value_the_site_does_not_admit_is_refused_with_its_path() {',
			`        assert_eq!(resolve(${q(jsonAt(refused.keys, UNCATALOGUED_KIND_ID))}), Err(${q(`options: ${refused.refs[0]!.path} does not admit kind id ${UNCATALOGUED_KIND_ID} (allowed: [${site.allowedIds.join(', ')}])`)}.to_string()));`,
			'    }'
		);
	}
	const unbalanced = plan.indentId === 0 ? undefined : unbalancedLeafOf(leaves, plan);
	if (unbalanced !== undefined) {
		L.push(
			'',
			'    #[test]',
			'    fn an_unbalanced_indent_is_refused() {',
			`        assert_eq!(resolve(${q(jsonAt(unbalanced.leaf.keys, plan.indentId))}), Err(${q(`options: ${unbalanced.kind} opens an indent it never dedents`)}.to_string()));`,
			'    }'
		);
	}
	L.push('}');
	return L;
}

function unbalancedLeafOf(leaves: readonly SmokeLeaf[], plan: RenderOptionsPlan): { leaf: SmokeLeaf; kind: string } | undefined {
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
		throw emitShapeFailure({ code: 'seated-site-edge-mismatch', message: `seated site '${site.address}' writes '${site.label}', which is not the seated kind's edge` });
	}
	return spacing.side;
}

export function seatedTableNames(plan: RenderOptionsPlan): ReadonlySet<string> {
	return new Set(plan.spacingSites.filter((site) => site.seat !== undefined).map((site) => seatTableName(site.source, site.slot)));
}

export function seatTablesOf(plan: RenderOptionsPlan): SeatTable[] {
	const bySlot = new Map<string, { name: string; rows: Map<number, number> }>();
	plan.spacingSites.forEach((site, index) => {
		if (site.seat === undefined) return;
		if (seatEdgeSide(site) !== 'after') {
			throw emitShapeFailure({ code: 'seated-site-edge-mismatch', message: `seated site '${site.address}' fills the element's before edge; a sibling gap is the element's after edge` });
		}
		const id = site.seat.kindId;
		if (id === undefined) throw new Error(`seated site '${site.address}' seats '${site.seat.kind}', which has no kind id`);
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
	const bySlot = new Map<string, { name: string; anyName: string; rows: { seat: number; run: number }[]; any?: number }>();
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
		const seat = plan.spacingSites.findIndex((other) => other.source === site.source && other.slot === site.slot && other.seat?.kind === ending);
		if (seat < 0) throw new Error(`run site '${site.address}' of '${site.source}' ends '${ending}', which has no seat there`);
		table.rows.push({ seat, run: index });
	});
	return [...bySlot.values()];
}

function separatorSitesOf(plan: RenderOptionsPlan): Map<number, number> {
	const rows = new Map<number, number>();
	plan.spacingSites.forEach((site, index) => {
		if (site.role !== 'separator') return;
		if (site.kindId === undefined) throw new Error(`separator site '${site.address}' of '${site.source}' has no kind id`);
		if (rows.has(site.kindId)) throw new Error(`${site.source} has two separator sites`);
		rows.set(site.kindId, index);
	});
	return rows;
}

export function carriesPerNodeValue(site: SpacingSite): boolean {
	return site.role === 'separator' || site.spacing?.at === 'separator';
}

function seamOf(site: SpacingSite): SeamAddress {
	if (site.spacing?.at !== 'seam') throw emitShapeFailure({ code: 'site-not-a-seam', message: `options.rs: site '${site.address}' of '${site.source}' is not a seam` });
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
	const byKind = new Map<number, { before?: number; after?: number; beforeArms: EdgeArmRow[]; afterArms: EdgeArmRow[] }>();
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
	if (top >= ERROR_KIND_ID) throw new Error(`options.rs: ${name} keys a row by ${ERROR_KIND_NAME}'s id ${ERROR_KIND_ID}`);
	return top + 1;
}

function kindIdList(ids: readonly number[]): string {
	return ids.map((id) => `KindId(${id})`).join(', ');
}

type IdType = 'SiteId' | 'FlankId' | 'EdgeRow' | 'FieldId';

function idLiteral(type: IdType, id: number): string {
	if (id > 0xffff) throw new Error(`options.rs: ${type} ${id} does not fit a u16`);
	return `${type}(${id})`;
}

function idOrNone(type: IdType, id: number | undefined): string {
	return id === undefined ? 'None' : `Some(${idLiteral(type, id)})`;
}

function denseFlags(name: string, rows: readonly { readonly id: number; readonly flags: number }[], cell: 'KindFlags' | 'u16'): string[] {
	const byId = new Map(rows.map((row) => [row.id, row.flags]));
	const literal = (flags: number): string => (cell === 'u16' ? String(flags) : `${cell}(${flags})`);
	const cells = Array.from({ length: denseWidth(name, byId.keys()) }, (_, id) => literal(byId.get(id) ?? 0));
	const L = [`pub static ${name}: &[${cell}] = &[`];
	for (let i = 0; i < cells.length; i += 32) L.push(`    ${cells.slice(i, i + 32).join(', ')},`);
	L.push('];', '');
	return L;
}

function denseTable(name: string, type: IdType, entries: ReadonlyMap<number, number>): string[] {
	return denseCells(name, type, new Map([...entries].map(([id, value]) => [id, idLiteral(type, value)])));
}

function denseCells(name: string, type: string, entries: ReadonlyMap<number, string>): string[] {
	const cells = Array.from({ length: denseWidth(name, entries.keys()) }, (_, id) => {
		const cell = entries.get(id);
		return cell === undefined ? 'None' : `Some(${cell})`;
	});
	const L = [`pub static ${name}: &[Option<${type}>] = &[`];
	for (let i = 0; i < cells.length; i += 16) L.push(`    ${cells.slice(i, i + 16).join(', ')},`);
	L.push('];', '');
	return L;
}

function boundaryArmsRs(arms: readonly BoundaryArm[]): string {
	return `&[${arms
		.map(
			(arm) =>
				`::sittir_core::options::BoundaryArm { next: KindId(${arm.next}), field: ${arm.field === undefined ? 'None' : `Some(FieldId(${arm.field}))`}, marks: &[${arm.marks.map(boundaryMarkRs).join(', ')}] }`
		)
		.join(', ')}]`;
}

function boundaryMarkRs(mark: BoundaryMark): string {
	switch (mark.at) {
		case 'site':
			return `::sittir_core::options::BoundaryMark::Site(${idLiteral('SiteId', mark.site)})`;
		case 'flank':
			return `::sittir_core::options::BoundaryMark::Flank(${idLiteral('SiteId', mark.site)})`;
		case 'seam':
			return `::sittir_core::options::BoundaryMark::Seam(${mark.kinds})`;
	}
}

export function renderOptionsRs(
	plan: RenderOptionsPlan,
	addresses: AddressTables,
	kindEntries: readonly IdEntry[],
	boundaries: readonly KindBoundary[] = [],
	tokenSeams: ReadonlyMap<number, string> = new Map()
): string {
	const L: string[] = [];
	const siteIndex = siteIndexOf(plan);
	L.push('// @generated - render options: site table and resolver. Do not hand-edit.', '');
	const fieldQualified =
		plan.seatWrappers.some((row) => row.field !== undefined) ||
		boundaries.some((row) => [...row.before, ...row.after].some((arm) => arm.field !== undefined));
	const fieldIds = fieldQualified ? 'FieldId, ' : '';
	L.push('use ::sittir_core::options::{KindFlags, ResolvedOptions, SeatPath};', `use ::sittir_core::types::{Delimiter, EdgeRow, ${fieldIds}FlankId, KindId, SiteId};`, '');
	L.push(`pub const SPACING_SITE_COUNT: usize = ${plan.spacingSites.length};`);
	L.push(`pub const DELIMITER_SITE_COUNT: usize = ${plan.delimiterSites.length};`, '');
	plan.spacingSites.forEach((s, i) => L.push(`pub const ${s.constName}: SiteId = ${idLiteral('SiteId', i)};`));
	plan.delimiterSites.forEach((s, i) => L.push(`pub const ${s.constName}: FlankId = ${idLiteral('FlankId', i)};`));
	L.push('');
	L.push('/// (kind, address, label, allowed kind ids), in canonical path order.');
	L.push('pub static SPACING_SITES: &[(&str, &str, &str, &[KindId])] = &[');
	for (const s of plan.spacingSites) {
		L.push(`    (${q(s.display)}, ${q(s.address)}, ${q(s.label)}, &[${kindIdList(s.allowedIds)}]),`);
	}
	L.push('];', '');
	const sited = new Map(edgeSitesOf(plan).map((row) => [row.kind, row]));
	const bounded = new Map(boundaries.map((row) => [row.kind, row]));
	const edgeRows = [...new Set([...sited.keys(), ...bounded.keys()])]
		.sort((a, b) => a - b)
		.map((kind) => ({ ...(sited.get(kind) ?? { kind, beforeArms: [], afterArms: [] }), bounds: bounded.get(kind) }));
	L.push('/// The edge seams and boundary arms of every kind that owns either, in kind id order.');
	L.push('pub static EDGE_SITES: &[::sittir_core::options::EdgeSite] = &[');
	const armSites = (arms: readonly EdgeArmRow[]): string =>
		`&[${arms.map((a) => `::sittir_core::options::ArmSite { arm: KindId(${a.arm}), site: ${idLiteral('SiteId', a.site)} }`).join(', ')}]`;
	for (const e of edgeRows) {
		L.push(
			`    ::sittir_core::options::EdgeSite { before: ${idOrNone('SiteId', e.before)}, after: ${idOrNone('SiteId', e.after)}, before_arms: ${armSites(e.beforeArms)}, after_arms: ${armSites(e.afterArms)}, before_bounds: ${boundaryArmsRs(e.bounds?.before ?? [])}, after_bounds: ${boundaryArmsRs(e.bounds?.after ?? [])} },`
		);
	}
	L.push('];', '');
	L.push('/// Per kind id, its row in `EDGE_SITES`.');
	L.push(...denseTable('EDGE_ROWS', 'EdgeRow', new Map(edgeRows.map((e, row) => [e.kind, row]))));
	L.push('/// Per kind id, its `KindFlags`: `ANON` (the parser\'s anonymous token), `LINE_TERMINATED`, `LINE_BREAK_TERMINATED`, `OWN_TEXT`, `JOINS_NEXT`, `TERMINATOR_ONLY`.');
	L.push(...denseFlags('KIND_FLAGS', plan.kindFlags, 'KindFlags'));
	L.push('/// Per kind id, the layout kinds its leaf pattern takes before it (low byte) and after it (high byte); 0 where the kind has no stamp.');
	L.push(...denseFlags('LEAF_EDGES', plan.leafEdges, 'u16').map((line) => line.replace('pub static', 'pub const')));
	L.push('/// (kind, `<slot>_delimiter` key, allowed delimiters, default delimiters), in site order.');
	L.push('pub static DELIMITER_SITES: &[(&str, &str, Delimiter, Delimiter)] = &[');
	for (const s of plan.delimiterSites) L.push(`    (${q(s.display)}, ${q(`${s.slot}_delimiter`)}, Delimiter(${s.allowed}), Delimiter(${s.defaultBits})),`);
	L.push('];', '');
	L.push(`pub const INDENT_KIND: KindId = KindId(${plan.indentId});`);
	L.push(`pub const DEDENT_KIND: KindId = KindId(${plan.dedentId});`, '');
	L.push('/// (kind, its indent-capable sites in rule order): an indent opened at one site is dedented at a later one of the same kind.');
	L.push('pub static DEPTH_SITES: &[(&str, &[SiteId])] = &[');
	for (const d of plan.depthSites) L.push(`    (${q(d.kind)}, &[${d.sites.map((site) => idLiteral('SiteId', site)).join(', ')}]),`);
	L.push('];', '');
	L.push('#[must_use]');
	L.push("pub fn spacing_text(kind: KindId) -> &'static str {");
	L.push('    match kind {');
	for (const w of plan.whitespaceText) {
		L.push(`        KindId(${w.id}) => ${q(depthBreakOf(w.text))},`);
	}
	L.push('        _ => "",');
	L.push('    }');
	L.push('}', '');
	L.push('#[must_use]');
	L.push("pub fn allowed(site: SiteId) -> &'static [KindId] {", '    SPACING_SITES[site.index()].3', '}', '');
	L.push('/// Every layout kind (each `_layout` member, the depth movers among them where the grammar has them), the domain of `spacing_text`.');
	L.push(`pub const LAYOUT_KINDS: &[KindId] = &[${kindIdList(plan.whitespaceText.map((w) => w.id))}];`, '');
	L.push('/// The kind id the grammar gives each gap kind, by `LayoutKinds` bit.');
	L.push(`pub const GAPS: &[(u8, KindId)] = &[${plan.gaps.map((g) => `(${g.bit}, KindId(${g.id}))`).join(', ')}];`, '');
	L.push(
		'pub const WHITESPACE: ::sittir_core::render::WhitespaceTable = ::sittir_core::render::WhitespaceTable { text_of: spacing_text, indent: INDENT_KIND, dedent: DEDENT_KIND, leaf_edges: LEAF_EDGES, gaps: GAPS };',
		''
	);
	L.push('/// Per spacing site, in vector order: the arm its table holds by default and the strength that default carries.');
	L.push('pub static SITE_SPECS: &[::sittir_core::options::SiteSpec] = &[');
	for (const s of plan.spacingSites) L.push(`    ::sittir_core::options::SiteSpec { default_arm: KindId(${s.defaultId}), strength: ::sittir_core::spacing::SeamStrength::${s.strength} },`);
	L.push('];', '');
	for (const table of seatTablesOf(plan)) {
		L.push("/// Per kind id, the site a seated element's after gap reads.");
		L.push(...denseTable(table.name, 'SiteId', new Map(table.rows.map((row) => [row.kindId, row.site]))));
	}
	const siteId = (index: number) => `SiteId(${index})`;
	for (const table of runTablesOf(plan)) {
		L.push("/// Per seat site of an item that ends a run, that kind's own run site.");
		L.push(`pub static ${table.name}: &[(SiteId, SiteId)] = &[${table.rows.map((row) => `(${siteId(row.seat)}, ${siteId(row.run)})`).join(', ')}];`);
		L.push("/// The run site every other kind's run takes.");
		L.push(`pub const ${table.anyName}: Option<SiteId> = ${table.any === undefined ? 'None' : `Some(${siteId(table.any)})`};`);
	}
	L.push('/// Per kind id of a wrapper, the way its seat passes through to the node it holds.');
	L.push(...denseCells('SEAT_WRAPPERS', 'SeatPath', new Map(plan.seatWrappers.map((row) => [row.id, row.field === undefined ? 'SeatPath::Content' : `SeatPath::Field(${idLiteral('FieldId', row.field)})`]))));
	L.push("/// Per kind id of a list, the site its items' separator reads.");
	L.push(...denseTable('SEPARATOR_SITES', 'SiteId', separatorSitesOf(plan)));
	L.push('/// Per kind id of a token whose render writes no text, the seam it writes in its place.');
	L.push(...denseCells('TOKEN_SEAMS', '::sittir_core::layout_kinds::LayoutKinds', tokenSeams));
	L.push('#[must_use]');
	L.push('pub fn defaults() -> ResolvedOptions {');
	L.push('    ResolvedOptions {');
	L.push('        spacing: ResolvedOptions::default_spacing(SITE_SPECS),');
	L.push('        delimiter: DELIMITER_SITES.iter().map(|s| s.3).collect(),');
	L.push('        edges: EDGE_SITES,');
	L.push('        edge_rows: EDGE_ROWS,');
	L.push('        kind_flags: KIND_FLAGS,');
	L.push('        seat_wrappers: SEAT_WRAPPERS,');
	L.push('        separator_sites: SEPARATOR_SITES,');
	L.push('        token_seams: TOKEN_SEAMS,');
	L.push('        sites: SITE_SPECS,');
	L.push('        allowed,');
	L.push('        width: None,');
	L.push(`        newline: ${q(plan.newline)}.to_string(),`);
	if (plan.indent !== '') L.push(`        indent: ${q(plan.indent)}.to_string(),`);
	else L.push('        ..ResolvedOptions::default()');
	L.push('    }');
	L.push('}', '');
	L.push('#[must_use]');
	L.push('pub fn delimiter_allowed(site: FlankId) -> Delimiter {', '    DELIMITER_SITES[site.index()].2', '}', '');
	L.push(...emitAddressTrie(plan, addresses, siteIndex, kindEntries));
	L.push('#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]');
	L.push('pub struct Sites;', '');
	L.push('impl ::sittir_core::options::OptionSites for Sites {');
	L.push('    const TABLES: ::sittir_core::options::OptionTables = ::sittir_core::options::OptionTables {');
	L.push('        addresses: ADDRESSES,');
	L.push('        allowed,');
	L.push('        delimiter_allowed,');
	L.push('        depth_sites: DEPTH_SITES,');
	L.push('        indent: INDENT_KIND,');
	L.push('        dedent: DEDENT_KIND,');
	L.push(`        indent_chars: ${q(plan.indentChars.join(''))},`);
	L.push(`        newline_arms: &[${plan.newlineArms.map(q).join(', ')}],`);
	L.push(`        width: ${plan.width === true},`);
	L.push('    };');
	L.push('}', '');
	L.push('pub type Options = ::sittir_core::options::Options<Sites>;', '');
	L.push(...resolveTests(plan, addresses, siteIndex, kindEntries));
	return L.join('\n') + '\n';
}

