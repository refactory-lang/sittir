import type { NodeMap } from '../types.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import {
	storageNodeOf,
	AbstractAssembledCompound,
	AssembledLeaf,
	AssembledPattern,
	AssembledSupertype,
	isFixedTextLeaf,
	isNodeRef,
	storageKindOfRef
} from './node-map.ts';
import { displayNameOf } from './display-name.ts';
import { DEDENT_TEXT, DEPTH_KINDS, INDENT_TEXT, LAYOUT_SUPERTYPE, type Layout } from '../../dsl/primitives/spacing.ts';
import { CharSet, leadingChars, patternDfa, trailingChars } from './pattern-automaton.ts';
import { lineEndingsOf } from './line-endings.ts';
import { isRepeatedMultiplicity } from '@sittir/model/multiplicity';
import { INDENT_MEMBERS, NEWLINE_MEMBER, SPACE_MEMBER, TIGHT_MEMBER, canonicalText } from '../../dsl/whitespace.ts';

export function declaresWhitespace(nodeMap: Pick<NodeMap, 'nodes'>): boolean {
	return storageNodeOf(nodeMap.nodes.get(LAYOUT_SUPERTYPE)) instanceof AssembledSupertype;
}

export function layoutSymbolsOf(nodeMap: Pick<NodeMap, 'nodes'>): ReadonlyMap<string, string> {
	const node = nodeMap.nodes.get(LAYOUT_SUPERTYPE);
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledSupertype)) {
		throw emitShapeFailure({ code: 'layout-supertype-incomplete', message: `grammar: no '${LAYOUT_SUPERTYPE}' supertype lists the layout kinds` });
	}
	const parseNames = nodeStorage.subtypeParseNames ?? {};
	return new Map(nodeStorage.subtypeNames.map((name) => [parseNames[name] ?? displayNameOf(name, nodeMap), name]));
}

export function layoutKindsOf(nodeMap: NodeMap): readonly string[] {
	return [...layoutSymbolsOf(nodeMap).keys()];
}

export interface DepthMembers {
	readonly indent?: string;
	readonly dedent?: string;
}

export function depthMembersOf(nodeMap: Pick<NodeMap, 'nodes'>): DepthMembers {
	const find = (role: 'indent' | 'dedent', text: string): string | undefined =>
		[...nodeMap.nodes].find(([, node]) => {
		const nodeStorage = storageNodeOf(node);
		return node.externalRole === role || (isFixedTextLeaf(nodeStorage) && nodeStorage.text === text);
	})?.[0];
	const indent = find('indent', INDENT_TEXT);
	const dedent = find('dedent', DEDENT_TEXT);
	return { ...(indent === undefined ? {} : { indent }), ...(dedent === undefined ? {} : { dedent }) };
}

export function layoutTokenKindsOf(nodeMap: Pick<NodeMap, 'nodes'>): ReadonlySet<string> {
	const depth = Object.values(depthMembersOf(nodeMap));
	return new Set(declaresWhitespace(nodeMap) ? [...layoutSymbolsOf(nodeMap).values(), ...depth] : depth);
}

export function whitespaceKindsOf(nodeMap: NodeMap): readonly string[] {
	return layoutKindsOf(nodeMap).filter((arm) => !(DEPTH_KINDS as readonly string[]).includes(arm));
}

export interface LineBreakingKinds {
	readonly arms: readonly string[];
	readonly defaultArm: Layout;
}

export function lineBreakingKinds(nodeMap: NodeMap): LineBreakingKinds {
	const symbols = layoutSymbolsOf(nodeMap);
	const textOf = (arm: string): string | undefined => {
		const node = nodeMap.nodes.get(symbols.get(arm)!);
		const nodeStorage = storageNodeOf(node);
		return nodeStorage !== undefined && isFixedTextLeaf(nodeStorage) ? nodeStorage.text : undefined;
	};
	const arms = whitespaceKindsOf(nodeMap).filter((arm) => textOf(arm)?.includes('\n') === true);
	const defaultArm = arms.find((arm) => symbols.get(arm) === NEWLINE_MEMBER);
	if (defaultArm === undefined) {
		throw emitShapeFailure({ code: 'layout-supertype-incomplete', message: `grammar: a line-terminated trivia kind's after edge admits only line breaks, but '${LAYOUT_SUPERTYPE}' lists no '${NEWLINE_MEMBER}' to default to` });
	}
	return { arms, defaultArm };
}

export interface RootEdgeKinds {
	readonly before: Layout;
	readonly after: Layout;
}

export function rootEdgeKinds(nodeMap: NodeMap): RootEdgeKinds {
	const armOf = new Map([...layoutSymbolsOf(nodeMap)].map(([arm, symbol]) => [symbol, arm]));
	const tight = armOf.get(TIGHT_MEMBER);
	if (tight === undefined) throw emitShapeFailure({ code: 'layout-supertype-incomplete', message: `grammar: the root's edges default to '${TIGHT_MEMBER}', which '${LAYOUT_SUPERTYPE}' does not list` });
	if (nodeMap.fileTypes.length === 0) return { before: tight, after: tight };
	const newline = armOf.get(NEWLINE_MEMBER);
	if (newline === undefined) {
		throw emitShapeFailure({ code: 'layout-supertype-incomplete', message: `grammar: it declares file types, so its root ends in '${NEWLINE_MEMBER}', which '${LAYOUT_SUPERTYPE}' does not list` });
	}
	return { before: tight, after: newline };
}

export function defaultWhitespaceKindOf(nodeMap: NodeMap): Layout {
	const armOf = new Map([...layoutSymbolsOf(nodeMap)].map(([arm, symbol]) => [symbol, arm]));
	const arm = armOf.get(SPACE_MEMBER) ?? armOf.get(TIGHT_MEMBER);
	if (arm === undefined) throw emitShapeFailure({ code: 'layout-supertype-incomplete', message: `grammar: '${LAYOUT_SUPERTYPE}' lists neither '${SPACE_MEMBER}' nor '${TIGHT_MEMBER}'` });
	return arm;
}

export function indentChars(nodeMap: NodeMap): readonly string[] {
	if (!declaresWhitespace(nodeMap)) return [];
	const admitted = new Set(layoutSymbolsOf(nodeMap).values());
	return INDENT_MEMBERS.flatMap((member) => {
		const node = admitted.has(member) ? nodeMap.nodes.get(member) : undefined;
		const nodeStorage = storageNodeOf(node);
		return nodeStorage !== undefined && isFixedTextLeaf(nodeStorage) ? [nodeStorage.text] : [];
	});
}

export function newlineArms(nodeMap: NodeMap): readonly string[] {
	return lineEndingsOf(nodeMap).arms;
}

export const PREFERRED_NEWLINE = canonicalText(NEWLINE_MEMBER);

export interface IndentProblem {
	readonly code: 'indent-undeclared' | 'indent-not-admitted';
	readonly message: string;
	readonly proposal: string;
}

export function indentProblemOf(chars: readonly string[], declared: string | undefined, grammar: string): IndentProblem | undefined {
	if (chars.length === 0) {
		return declared === undefined
			? undefined
			: {
					code: 'indent-not-admitted',
					message: `options: ${grammar} declares indent ${JSON.stringify(declared)} but its whitespace admits no indent characters`,
					proposal: `Remove indent from the options of ${grammar}.`
				};
	}
	if (declared === undefined) {
		return {
			code: 'indent-undeclared',
			message: `options: ${grammar} admits indent characters ${JSON.stringify(chars)} but declares no indent`,
			proposal: `Add indent: preference(unit) to its options, where unit is one or more of ${JSON.stringify(chars)}.`
		};
	}
	if (declared === '' || ![...declared].every((c) => chars.includes(c))) {
		return {
			code: 'indent-not-admitted',
			message: `options: ${grammar} indent ${JSON.stringify(declared)} is not one or more of ${JSON.stringify(chars)}`,
			proposal: `Declare indent: preference(unit) with a unit made of ${JSON.stringify(chars)}.`
		};
	}
	return undefined;
}

export function indentUnitOf(nodeMap: NodeMap, declared: string | undefined, grammar: string): string {
	const problem = indentProblemOf(indentChars(nodeMap), declared, grammar);
	if (problem !== undefined) throw emitShapeFailure({ code: 'indent-invalid', message: `${problem.message}; ${problem.proposal}` });
	return declared ?? '';
}

export const LAYOUT_KIND_BITS: Readonly<Record<string, number>> = {
	_tight: 1 << 0,
	_space: 1 << 1,
	_tab: 1 << 2,
	_newline: 1 << 3,
	_blankline: 1 << 4,
	_double_blankline: 1 << 5
};

export interface LeafEdges {
	readonly leading: number;
	readonly trailing: number;
}

export function leafEdgesOf(node: AssembledLeaf, nodeMap: NodeMap): LeafEdges | undefined {
	const declared = declaresWhitespace(nodeMap)
		? [...layoutSymbolsOf(nodeMap).values()].flatMap((symbol) => {
				const bit = LAYOUT_KIND_BITS[symbol];
				const member = nodeMap.nodes.get(symbol);
				const memberStorage = storageNodeOf(member);
				return bit !== undefined && memberStorage !== undefined && isFixedTextLeaf(memberStorage) ? [{ bit, text: memberStorage.text }] : [];
			})
		: [];
	const gaps = declared.some(({ text }) => text === '') ? declared : [{ bit: LAYOUT_KIND_BITS[TIGHT_MEMBER]!, text: '' }, ...declared];
	const all = gaps.reduce((set, { bit }) => set | bit, 0);
	const pattern = node instanceof AssembledPattern ? node.textPattern : undefined;
	const dfa = pattern === undefined ? undefined : patternDfa(pattern);
	const accepts = (edge: CharSet | undefined): number =>
		edge === undefined
			? all
			: gaps.reduce((set, { bit, text }) => (text !== '' && [...text].every((c) => edge.has(c.codePointAt(0)!)) ? set : set | bit), 0);
	const leading = node.immediate ? LAYOUT_KIND_BITS[TIGHT_MEMBER]! : accepts(dfa && leadingChars(dfa));
	const trailing = accepts(dfa && trailingChars(dfa));
	return !node.immediate && leading === all && trailing === all ? undefined : { leading, trailing };
}

const LAYOUT_KINDS_PATH = '::sittir_core::layout_kinds::LayoutKinds';

export const TIGHT_KINDS = `${LAYOUT_KINDS_PATH}::TIGHT`;
export const NEWLINE_KINDS = `${LAYOUT_KINDS_PATH}::NEWLINE`;
export const SEPARATING_KINDS = `${LAYOUT_KINDS_PATH}::SEPARATING`;
export const NO_KINDS = `${LAYOUT_KINDS_PATH}::NONE`;

export function layoutKindsOfText(text: string): string {
	const breaks = [...text].filter((c) => c === '\n').length;
	if (breaks === 0) return `${LAYOUT_KINDS_PATH}::${text === '' ? 'TIGHT' : text.includes('\t') ? 'TAB' : 'SPACE'}`;
	return `${LAYOUT_KINDS_PATH}::${breaks === 1 ? 'NEWLINE' : breaks === 2 ? 'BLANKLINE' : 'DOUBLE_BLANKLINE'}`;
}

export function breakingKindsOfText(text: string): string {
	const breaks = Math.min(3, Math.max(1, [...text].filter((c) => c === '\n').length));
	return `${LAYOUT_KINDS_PATH}::from_bits(${0x78 & ~((8 << (breaks - 1)) - 1)})`;
}

const terminatorOnlyKindsByNodeMap = new WeakMap<Pick<NodeMap, 'nodes'>, ReadonlySet<string>>();

export function terminatorOnlyKinds(nodeMap: Pick<NodeMap, 'nodes'>): ReadonlySet<string> {
	const cached = terminatorOnlyKindsByNodeMap.get(nodeMap);
	if (cached !== undefined) return cached;
	const kinds = new Set<string>();
	for (const node of nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound)) continue;
		for (const slot of nodeStorage.slots) {
			if (!slot.values.some((value) => isRepeatedMultiplicity(value.multiplicity) && value.separator === undefined)) continue;
			const items = new Set(slot.values.flatMap((value) => (isNodeRef(value) ? itemKindsOf(nodeMap, storageKindOfRef(value.node), new Set()) : [])));
			for (const item of items) {
				const leaf = nodeMap.nodes.get(item);
				const leafStorage = storageNodeOf(leaf);
				if (leafStorage === undefined || !isFixedTextLeaf(leafStorage)) continue;
				if ([...items].some((other) => other !== item && ownEndTextsOf(nodeMap, other).has(leafStorage.text))) kinds.add(item);
			}
		}
	}
	terminatorOnlyKindsByNodeMap.set(nodeMap, kinds);
	return kinds;
}

function itemKindsOf(nodeMap: Pick<NodeMap, 'nodes'>, kind: string, seen: Set<string>): string[] {
	if (seen.has(kind)) return [];
	seen.add(kind);
	const node = nodeMap.nodes.get(kind);
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledSupertype) return nodeStorage.subtypeNames.flatMap((subtype) => itemKindsOf(nodeMap, subtype, seen));
	return node === undefined ? [] : [kind];
}

function ownEndTextsOf(nodeMap: Pick<NodeMap, 'nodes'>, kind: string): ReadonlySet<string> {
	const texts = new Set<string>();
	for (const end of storageNodeOf(nodeMap.nodes.get(kind))?.endTerminals ?? []) {
		if (end === 'empty' || 'pattern' in end) continue;
		if ('literal' in end) texts.add(end.literal);
		else {
			const leaf = nodeMap.nodes.get(end.symbol);
			const leafStorage = storageNodeOf(leaf);
			if (leafStorage !== undefined && isFixedTextLeaf(leafStorage)) texts.add(leafStorage.text);
		}
	}
	return texts;
}
