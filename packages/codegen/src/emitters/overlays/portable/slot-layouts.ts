import type { PortableBuildTable, PortableSlotLayouts } from '@sittir/model/portable-table';
import { AbstractAssembledCompound, AssembledList, isMultiple, separatorCandidateTexts, storageNodeOf, valueParseKindsOf, type AssembledNode } from '../../../compiler/model/node-map.ts';
import type { SitePreference } from '../../../compiler/model/site-preferences.ts';
import { expandToConcreteParseKinds } from '../../shared.ts';
import type { NodeMap } from '../../../compiler/types.ts';
import { NEWLINE_ARMS } from '../../../dsl/whitespace.ts';

const PLACED_ABOVE: Readonly<Record<string, Pick<PortableSlotLayouts, 'everyComment' | 'frontOnly'>>> = {
	python: { everyComment: true, frontOnly: false },
	typescript: { everyComment: false, frontOnly: false },
	go: { everyComment: false, frontOnly: true }
};

const LINE_ARMS: ReadonlySet<string> = new Set(['newline', 'blankline', 'double_blankline']);
const INDENTATION: ReadonlySet<string> = new Set(['_indent', '_dedent']);

type Layout = 'lines' | 'bracket' | 'other';
type Found = Layout | 'bare';

interface Delimiters {
	readonly opens: RegExp;
	readonly closes: RegExp;
}

const BRACKETS: Delimiters = { opens: /[([{<]$/, closes: /^[)\]}>]/ };
const QUOTES: Delimiters = { opens: /["'`]$/, closes: /^$/ };

function enclosed(layout: unknown, slot: string, delimiters: Delimiters, open: boolean): boolean | undefined {
	if (Array.isArray(layout)) {
		let within = open;
		for (const part of layout) {
			const text = (part as { readonly STRING?: string } | null)?.STRING;
			if (text !== undefined && delimiters.opens.test(text)) within = true;
			else if (text !== undefined && delimiters.closes.test(text)) within = open;
			const found = enclosed(part, slot, delimiters, within);
			if (found !== undefined) return found;
		}
		return undefined;
	}
	if (typeof layout !== 'object' || layout === null) return undefined;
	if ((layout as { readonly slot?: string }).slot === slot) return open;
	for (const value of Object.values(layout)) {
		const found = enclosed(value, slot, delimiters, open);
		if (found !== undefined) return found;
	}
	return undefined;
}

const indents = (layout: unknown): boolean =>
	typeof layout === 'object' && layout !== null && (INDENTATION.has((layout as { readonly SYMBOL?: string }).SYMBOL ?? '') || Object.values(layout).some(indents));

const only = (found: readonly Layout[]): Layout => (new Set(found).size === 1 ? found[0]! : 'other');

const classified = (found: ReadonlySet<Found>): Layout | undefined => {
	const listed = [...found].filter((each) => each !== 'bare');
	if (listed.length === 0) return undefined;
	const layout = only(listed);
	return layout === 'bracket' && found.has('bare') ? 'other' : layout;
};

const suffixesOf = (path: string): readonly string[] => path.split('.').map((_, at, steps) => steps.slice(at).join('.'));

export function slotLayoutsOf(grammar: string, table: PortableBuildTable, nodeMap: NodeMap, sites: readonly SitePreference[]): PortableSlotLayouts | undefined {
	const rules = PLACED_ABOVE[grammar];
	if (rules === undefined) return undefined;
	const nodes = [...nodeMap.nodes.values()];
	const byId = new Map(nodes.flatMap((node) => (node.kindId === undefined ? [] : [[node.kindId, node] as const])));
	const lineSites = new Set(
		sites.flatMap(({ kind, slot, defaultArm, spacing }) =>
			LINE_ARMS.has(defaultArm) && (spacing?.at === 'separator' || (spacing?.at === 'seam' && spacing.side === 'after')) ? [`${kind} ${slot}`] : []
		)
	);
	const slotsOf = (node: AssembledNode) => ('slots' in node ? storageNodeOf(node).slots : []);
	const layoutOfNode = (node: AssembledNode): unknown => {
		const stored = storageNodeOf(node);
		return stored instanceof AbstractAssembledCompound ? stored.templateLayout : undefined;
	};
	const encloses = (node: AssembledNode, slot: string, delimiters: Delimiters): boolean => enclosed(layoutOfNode(node), slot, delimiters, false) === true;
	const heldIn = (node: AssembledNode, key: string) => slotsOf(node).find((candidate) => candidate.name === key || candidate.propertyName === key);
	const bracketedAlong = (kind: number, keys: readonly string[]): boolean => {
		let holders = [byId.get(kind)];
		for (const key of keys) {
			const held = holders.flatMap((node) => {
				const slot = node === undefined ? undefined : heldIn(node, key);
				return slot === undefined ? [] : [[node!, slot] as const];
			});
			if (held.some(([node, slot]) => encloses(node, slot.name, BRACKETS))) return true;
			holders = held.flatMap(([, slot]) => expandToConcreteParseKinds(valueParseKindsOf(slot), nodeMap).map((each) => nodeMap.nodes.get(each)));
		}
		return false;
	};
	const holdsBody = (kind: string): boolean => {
		const node = nodeMap.nodes.get(kind);
		return (
			node !== undefined &&
			slotsOf(node).some((slot) =>
				expandToConcreteParseKinds(valueParseKindsOf(slot), nodeMap).some((each) => {
					const body = nodeMap.nodes.get(each);
					return body !== undefined && indents(layoutOfNode(body));
				})
			)
		);
	};
	const layoutAt = (kind: number, key: string): Layout | undefined => {
		const node = byId.get(kind);
		const slot = node === undefined ? undefined : heldIn(node, key);
		if (node === undefined || slot === undefined || !isMultiple(slot) || encloses(node, slot.name, QUOTES)) return undefined;
		const stored = storageNodeOf(node);
		const items = expandToConcreteParseKinds(valueParseKindsOf(slot), nodeMap);
		const onLines =
			lineSites.has(`${node.display.name} ${slot.name}`) ||
			indents(layoutOfNode(node)) ||
			(items.length > 0 && items.every(holdsBody)) ||
			(stored instanceof AssembledList && separatorCandidateTexts(stored, nodeMap).some(({ text }) => (NEWLINE_ARMS as readonly string[]).includes(text)));
		return onLines ? 'lines' : encloses(node, slot.name, BRACKETS) ? 'bracket' : 'other';
	};
	const uses = new Map<string, Map<string, Set<Found>>>();
	for (const [path, { arms }] of Object.entries(table.paths))
		for (const arm of arms)
			for (const route of arm.slots) {
				const step = route.steps[0]?.key;
				const places = [...(step === undefined ? [] : [[arm.kind, step] as const]), ...route.seats.map((seat) => seat.at)];
				const found = places.flatMap(([kind, key]) => layoutAt(kind, key) ?? []);
				const bracketed = found.includes('bracket') || bracketedAlong(arm.kind, route.steps.map(({ key }) => key));
				if (found.length === 0 && (route.list !== true || bracketed)) continue;
				const here: Found = found.includes('lines') ? 'lines' : bracketed ? 'bracket' : found.length === 0 ? 'bare' : 'other';
				const paths = uses.get(route.name) ?? uses.set(route.name, new Map()).get(route.name)!;
				(paths.get(path) ?? paths.set(path, new Set()).get(path)!).add(here);
			}
	const lines: string[] = [];
	const bracket: string[] = [];
	const byPath: Record<string, { readonly lines: readonly string[]; readonly bracket: readonly string[] }> = {};
	for (const [name, routed] of [...uses].sort(([a], [b]) => a.localeCompare(b))) {
		const paths = [...routed].flatMap(([path, found]) => {
			const layout = classified(found);
			return layout === undefined ? [] : [[path, layout] as const];
		});
		if (paths.length === 0) continue;
		const everywhere = only(paths.map(([, layout]) => layout));
		if (everywhere !== 'other') {
			(everywhere === 'lines' ? lines : bracket).push(name);
			continue;
		}
		const labelled = (wanted: Layout): readonly string[] =>
			[...new Set(paths.flatMap(([path]) => suffixesOf(path)))]
				.filter((label) => paths.filter(([path]) => suffixesOf(path).includes(label)).every(([, layout]) => layout === wanted))
				.sort();
		const held = { lines: labelled('lines'), bracket: labelled('bracket') };
		if (held.lines.length > 0 || held.bracket.length > 0) byPath[name] = held;
	}
	return { lines, bracket, byPath, ...rules };
}
