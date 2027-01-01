import { RuleWalker } from '../../dsl/rule-walker.ts';
import { ALIAS, SUPERTYPE, SYMBOL } from '@semmetree/model/rule-types';
import { readAnnotations, type RuleAnnotationsShape } from '@semmetree/model/annotations';
import type { AliasRule, LabelProvenance, Rule, SymbolRef, SymbolRule } from '@semmetree/model/rule';
import { copyBaseOf, type CopyBase } from '../../dsl/automatic-variants.ts';

export interface VariantChild {
	readonly kind: string;
	readonly name: string;
	readonly definedBy: LabelProvenance;
}

const walker = new RuleWalker<Rule<'link'>>();

function annotationsOf(rule: Rule<'link'>): RuleAnnotationsShape | undefined {
	const annotations = readAnnotations(rule);
	return annotations === undefined || Object.keys(annotations).every((key) => key === 'fieldSource' || key === 'symbolSource' || key === 'aliasSource' || key === 'placement') ? undefined : annotations;
}

function provenanceStamped(annotations: RuleAnnotationsShape): LabelProvenance {
	return annotations.definedBy ?? 'override';
}

export type OwnerOf = (owner: string) => string;

const SAME_OWNER: OwnerOf = (owner) => owner;

function variantArmOf(rule: Rule<'link'>, parentKind: string, ownerOf: OwnerOf): VariantChild | null {
	if (rule.type === SYMBOL) {
		const annotations = annotationsOf(rule);
		if (annotations?.variant === undefined || ownerOf(annotations.variantOf ?? '') !== parentKind) return null;
		return { kind: (rule as SymbolRule<'link'>).name, name: annotations.variant, definedBy: provenanceStamped(annotations) };
	}
	if (rule.type === ALIAS) {
		const alias = rule as AliasRule<'link'>;
		const annotations = annotationsOf(alias) ?? annotationsOf(alias.content);
		if (annotations?.variant === undefined || ownerOf(annotations.variantOf ?? '') !== parentKind) return null;
		return typeof alias.value === 'string' && alias.named ? { kind: alias.value, name: annotations.variant, definedBy: provenanceStamped(annotations) } : null;
	}
	return null;
}

export function variantChildrenOf(parentKind: string, rule: Rule<'link'>, ownerOf: OwnerOf = SAME_OWNER): VariantChild[] {
	const out: VariantChild[] = [];
	const seen = new Set<string>();
	const visit = (node: Rule<'link'>): void => {
		const arm = variantArmOf(node, parentKind, ownerOf);
		if (arm !== null) {
			if (!seen.has(arm.kind)) {
				seen.add(arm.kind);
				out.push(arm);
			}
			return;
		}
		const children = node.type === SUPERTYPE ? node.subtypes : walker.childrenOf(node);
		for (const child of children) visit(child);
	};
	visit(rule);
	return out;
}

export function deriveVariantChildren(rules: Record<string, Rule<'link'>>, baseOf: CopyBase = (kind) => kind, ownerOf: OwnerOf = SAME_OWNER): Map<string, VariantChild[]> {
	const out = new Map<string, VariantChild[]>();
	for (const [kind, rule] of Object.entries(rules)) {
		const owner = baseOf(kind);
		const held = out.get(owner) ?? [];
		const children = variantChildrenOf(owner, rule, ownerOf).filter((child) => !held.some((h) => h.kind === child.kind));
		if (children.length > 0) out.set(owner, [...held, ...children]);
	}
	return out;
}

export interface VariantChildrenSource {
	readonly linkedRules: Record<string, Rule<'link'>>;
	readonly provenance?: { readonly splitFrom?: Readonly<Record<string, string>>; readonly collapsedFrom?: Readonly<Record<string, string>> };
}

export function collapseRenamesOf(source: Pick<VariantChildrenSource, 'provenance'>): ReadonlyMap<string, string> {
	return new Map(Object.entries(source.provenance?.collapsedFrom ?? {}).map(([collapsed, original]) => [original, collapsed]));
}

export function variantChildrenOfGrammar(source: VariantChildrenSource): Map<string, VariantChild[]> {
	const renamedTo = collapseRenamesOf(source);
	return deriveVariantChildren(source.linkedRules, copyBaseOf(source.provenance?.splitFrom), (owner) => renamedTo.get(owner) ?? owner);
}

export function ownedVariants(
	children: ReadonlyMap<string, readonly VariantChild[]>,
	references: readonly SymbolRef[],
	baseOf: CopyBase
): Readonly<Record<string, string>> | undefined {
	const parents = new Map<string, Map<string, number>>();
	for (const ref of references) {
		const counts = parents.get(ref.to) ?? parents.set(ref.to, new Map()).get(ref.to)!;
		counts.set(ref.from, (counts.get(ref.from) ?? 0) + 1);
	}
	const soleOwner = (kind: string): string | undefined => {
		const counts = [...(parents.get(kind) ?? [])];
		const bases = new Set(counts.map(([from]) => baseOf(from)));
		return bases.size === 1 && counts.every(([, count]) => count === 1) ? [...bases][0] : undefined;
	};
	const minters = new Map<string, Set<string>>();
	for (const [owner, arms] of children)
		for (const arm of arms) if (arm.definedBy === 'override') minters.set(arm.kind, (minters.get(arm.kind) ?? new Set()).add(owner));
	const ownerOf = (kind: string): string | undefined => {
		const owners = minters.get(kind);
		if (owners === undefined) return soleOwner(kind);
		return owners.size === 1 ? [...owners][0] : undefined;
	};
	const out: Record<string, string> = {};
	for (const [owner, arms] of children)
		for (const arm of arms) if (ownerOf(arm.kind) === owner) out[arm.kind] = owner;
	return Object.keys(out).length > 0 ? out : undefined;
}
