import { describe, expect, it } from 'vitest';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { RuleWalker } from '../../dsl/rule-walker.ts';
import type { Body, BodyNode, IfNode } from '@semmetree/model/render-body';
import { runTemplateEmitter } from '../../emitters/templates.ts';
import { allGrammars } from '../../grammars.ts';
import type { RenderRule } from '@semmetree/model/rule';
import { CHOICE, STRING, SYMBOL } from '@semmetree/model/rule-types';
import { AbstractAssembledCompound, isMergeDisplay, isNodeRef, isUnresolvedRef, storageKindOfRef, storageNodeOf } from '../model/node-map.ts';
import { shapeOf } from '../alias-envelopes.ts';
import { mergeDifference, withoutLeading } from '../merge-shape.ts';
import type { NodeMap } from '../types.ts';

const FIXED_TOKEN = 'a fixed token written as its text';
const GATED_SEAM = 'a seam gated by the kinds a slot holds';
const LEAD_TOKEN = "a separator before a list's first item, which one kind always writes and the other never does";
const EDGE_SEAM = "the seams at a kind's own edges, which a kind whose rule is a choice doesn't take";
type Cause = typeof FIXED_TOKEN | typeof GATED_SEAM | typeof LEAD_TOKEN | typeof EDGE_SEAM;

interface Side {
	readonly node: AbstractAssembledCompound;
	readonly fixed: ReadonlyMap<string, string>;
	readonly choice: boolean;
}

interface Census {
	readonly causes: Set<Cause>;
	readonly others: string[];
}

const walker = new RuleWalker<RenderRule>();
const SEAMS = new Set<BodyNode['kind']>(['seam', 'wordSeam', 'tokenSeam', 'space', 'adjacent']);

const isSeamLike = (part: BodyNode): boolean =>
	SEAMS.has(part.kind) ||
	(part.kind === 'if' && part.arms.every((arm) => arm.kinds !== undefined && arm.body.every(isSeamLike)) && (part.fallback ?? []).every(isSeamLike));

const tokenTextOf = (rule: RenderRule, nodeMap: NodeMap): string | undefined => {
	if (rule.nonterminal !== false || rule.multiplicity !== undefined) return undefined;
	if (rule.type === STRING) return rule.value;
	if (rule.type !== SYMBOL) return undefined;
	const node = nodeMap.nodes.get(rule.name);
	return rule.literal ?? (node?.modelType === 'keyword' || node?.modelType === 'punctuation' ? node.text : undefined);
};

const fixedFieldsOf = (node: AbstractAssembledCompound, nodeMap: NodeMap): ReadonlyMap<string, string> => {
	const fixed = new Map<string, string>();
	const visit = (rule: RenderRule): void => {
		const text = rule.fieldName === undefined ? undefined : tokenTextOf(rule, nodeMap);
		if (text !== undefined && !node.slots.some((slot) => slot.name === rule.fieldName)) fixed.set(rule.fieldName!, text);
		else walker.childrenOf(rule).forEach(visit);
	};
	visit(nodeMap.normalizedRules[node.kind]!);
	return fixed;
};

const heldOf = (side: Side, slot: string): string =>
	side.fixed.has(slot)
		? `text ${side.fixed.get(slot)}`
		: JSON.stringify(
				(side.node.slots.find((each) => each.name === slot)?.values ?? [])
					.map((value) => (isNodeRef(value) && value.node !== undefined && !isUnresolvedRef(value.node) ? storageKindOfRef(value.node) : JSON.stringify(value)))
					.sort()
			);

const stemOf = (kind: string): string => kind.replace(/^_+/, '');

const normalized = (side: Side, part: BodyNode): string =>
	JSON.stringify(part, (key, value: unknown) => {
		if (key === 'join') return undefined;
		if (key === 'field' && typeof value === 'string') {
			for (const edge of ['before', 'after']) if (value === `${stemOf(side.node.kind)}_${edge}`) return `<kind>_${edge}`;
		}
		return value;
	});

const sameParts = (a: Side, left: readonly BodyNode[], b: Side, right: readonly BodyNode[]): boolean =>
	left.length === right.length && left.every((part, at) => normalized(a, part) === normalized(b, right[at]!));

const writtenSlot = (text: Side, textPart: BodyNode, slot: BodyNode): string | undefined =>
	textPart.kind === 'text' && slot.kind === 'slot' && text.fixed.get(slot.name) === textPart.text ? slot.name : undefined;

const fixedFieldsWriting = (side: Side, part: BodyNode): readonly string[] =>
	part.kind === 'text' ? [...side.fixed].flatMap(([field, text]) => (text === part.text ? [field] : [])) : [];

const writtenBoth = (a: Side, left: BodyNode, b: Side, right: BodyNode): string | undefined =>
	fixedFieldsWriting(a, left).find((field) => fixedFieldsWriting(b, right).includes(field));


function compareGates(a: Side, left: IfNode, b: Side, right: IfNode, at: string, census: Census): void {
	const sameTests =
		left.padded === right.padded &&
		left.arms.length === right.arms.length &&
		left.arms.every((arm, k) => arm.test === right.arms[k]!.test && JSON.stringify(arm.kinds) === JSON.stringify(right.arms[k]!.kinds)) &&
		(left.fallback === undefined) === (right.fallback === undefined);
	if (!sameTests) {
		census.others.push(`${at}: the gates test different slots or kinds`);
		return;
	}
	left.arms.forEach((arm, k) => compareBodies(a, arm.body, b, right.arms[k]!.body, `${at}.arms[${k}]`, census));
	if (left.fallback !== undefined) compareBodies(a, left.fallback, b, right.fallback!, `${at}.fallback`, census);
}

const ownEdges = (side: Side, gap: readonly BodyNode[]): boolean => gap.length > 0 && gap.every((part) => part.kind === 'seam' && ['before', 'after'].some((edge) => part.field === `${stemOf(side.node.kind)}_${edge}`));

function compareBodies(a: Side, left: Body, b: Side, right: Body, at: string, census: Census): void {
	const skeleton = (body: Body) => {
		const parts: BodyNode[] = [];
		const gaps: BodyNode[][] = [[]];
		for (const part of body) {
			if (isSeamLike(part)) gaps.at(-1)!.push(part);
			else {
				parts.push(part);
				gaps.push([]);
			}
		}
		return { parts, gaps };
	};
	const [l, r] = [skeleton(left), skeleton(right)];
	if (l.parts.length !== r.parts.length) {
		census.others.push(`${at}: ${l.parts.length} parts against ${r.parts.length}`);
		return;
	}
	const slots = l.parts.map((part, k): string | undefined => {
		const other = r.parts[k]!;
		if (part.kind === 'if' && other.kind === 'if') {
			compareGates(a, part, b, other, `${at}[${k}]`, census);
			return undefined;
		}
		if (normalized(a, part) === normalized(b, other)) return part.kind === 'slot' ? part.name : undefined;
		const written = writtenSlot(a, part, other) ?? writtenSlot(b, other, part) ?? writtenBoth(a, part, b, other);
		if (written !== undefined) census.causes.add(FIXED_TOKEN);
		else census.others.push(`${at}[${k}]: ${normalized(a, part)} against ${normalized(b, other)}`);
		return written;
	});
	l.gaps.forEach((gap, k) => {
		if (sameParts(a, gap, b, r.gaps[k]!)) return;
		const beside = [slots[k - 1], slots[k]].filter((slot): slot is string => slot !== undefined);
		if (beside.some((slot) => heldOf(a, slot) !== heldOf(b, slot))) census.causes.add(GATED_SEAM);
		else if ((a.choice && gap.length === 0 && ownEdges(b, r.gaps[k]!)) || (b.choice && r.gaps[k]!.length === 0 && ownEdges(a, gap))) census.causes.add(EDGE_SEAM);
		else census.others.push(`${at} before part ${k}: seams ${gap.map((part) => normalized(a, part)).join(' ')} against ${r.gaps[k]!.map((part) => normalized(b, part)).join(' ')}`);
	});
}

async function censusOf(grammar: string): Promise<Census> {
	const { nodeMap, kindEntries, renderRules, joins } = await emitReadyModel(grammar);
	const { bodies } = runTemplateEmitter({ grammar, nodeMap, renderRules, kindEntries, joins });
	const groups = new Map<string, Side[]>();
	for (const kind of nodeMap.nodes.values()) {
		if (kind.modelType === 'alias' || !bodies.has(kind.kind)) continue;
		const node = storageNodeOf(kind);
		if (!(node instanceof AbstractAssembledCompound)) continue;
		const key = JSON.stringify(withoutLeading(node.templateLayout));
		groups.set(key, [...(groups.get(key) ?? []), { node, fixed: fixedFieldsOf(node, nodeMap), choice: nodeMap.normalizedRules[node.kind]!.type === CHOICE }]);
	}
	const census: Census = { causes: new Set(), others: [] };
	const ctx = { nodes: nodeMap.nodes };
	const layoutsDiffer = (a: AbstractAssembledCompound, b: AbstractAssembledCompound): boolean => JSON.stringify(a.templateLayout) !== JSON.stringify(b.templateLayout);
	const leadOnly = (a: AbstractAssembledCompound, b: AbstractAssembledCompound): boolean =>
		JSON.stringify(withoutLeading(a.templateLayout)) === JSON.stringify(withoutLeading(b.templateLayout)) && mergeDifference(shapeOf(a, ctx), shapeOf(b, ctx)) === undefined;
	for (const [first, ...rest] of groups.values()) {
		for (const other of rest) {
			if (layoutsDiffer(first!.node, other.node)) {
				if (!leadOnly(first!.node, other.node)) continue;
				census.causes.add(LEAD_TOKEN);
			}
			compareBodies(first!, bodies.get(first!.node.kind)!, other, bodies.get(other.node.kind)!, `${first!.node.kind} against ${other.node.kind}`, census);
		}
	}
	for (const display of nodeMap.nodes.values()) {
		if (!isMergeDisplay(display)) continue;
		const forms = display.foldedKinds.flatMap((form) => {
			const node = storageNodeOf(form);
			return node instanceof AbstractAssembledCompound ? [node] : [];
		});
		for (const [index, form] of forms.entries()) for (const other of forms.slice(index + 1)) if (layoutsDiffer(form, other) && leadOnly(form, other)) census.causes.add(LEAD_TOKEN);
	}
	return census;
}

describe('kinds that agree by structure have templates that agree, once join stamps and the four specializations are taken together', () => {
	const causes = new Set<Cause>();
	for (const grammar of allGrammars()) {
		it(
			`${grammar}: every difference between two templates of one structure is one of the four specializations`,
			async () => {
				const census = await censusOf(grammar);
				for (const cause of census.causes) causes.add(cause);
				expect(census.others).toEqual([]);
			},
			FULL_PIPELINE_TIMEOUT
		);
	}

	it('meets the four specializations across the grammars', () => {
		expect([...causes].sort()).toEqual([FIXED_TOKEN, GATED_SEAM, LEAD_TOKEN, EDGE_SEAM].sort());
	});
});
