import type { ReplacingFn } from '@semmetree/model/transform';
import {
	parsePath,
	applyPath,
	reconstructWrapper,
	reconstructPrec,
	reconstructContainer,
	wrapInPrecStack,
	isEnrichGroupLiftSymbol,
	editGroupLift,
	readGroupLift,
	groupLiftOf,
	insideLexicalToken,
	memberIndex,
	namedFieldCount,
	ApplyPathSkip,
	blankSiteSkip,
	EVERY_ARM_KEY
} from './transform-path.ts';
import type { GroupLift, PathSegment } from './transform-path.ts';
import { isFieldPlaceholder, maybeKeywordSymbol } from '../primitives/field.ts';
import type { FieldPlaceholder } from '../primitives/field.ts';
import { alias, isAliasPlaceholder } from '../primitives/alias.ts';
import { editedCopy, refuseSplitDisplays } from '../primitives/copy.ts';
import type { AliasPlaceholder } from '../primitives/alias.ts';
import { isRulePlaceholder, type RulePlaceholder } from '../primitives/rule.ts';
import { canonicalRuleText } from './token-forms.ts';
import { ABSENT_VARIANT_NAME, directVariantOf, isVariantPlaceholder, variant, variantMintName, variantOwnerKind } from '../primitives/variant.ts';
import { isBlankVariantName } from '@semmetree/model/variant';
import { isRefinePlaceholder, refine, type RefinePlaceholder } from '../primitives/refine.ts';
import type { VariantPlaceholder } from '../primitives/variant.ts';
import { isArmDefault } from '../primitives/arm.ts';
import type { ArmDefaultPlaceholder } from '../primitives/arm.ts';
import { isPreference, type PreferencePlaceholder } from '../primitives/preference.ts';
import { isGroupPlaceholder } from '../primitives/group.ts';
import { isFlattenPlaceholder, type FlattenPlaceholder } from '../primitives/flatten.ts';
import { isRegexPlaceholder, type RegexPlaceholder } from '../primitives/regex.ts';
import { sameUpToGroups } from '../../util/pattern-pieces.ts';
import { isLeadPlaceholder, type LeadPlaceholder } from '../primitives/lead.ts';
import { isNarrowPlaceholder, type NarrowPlaceholder } from '../primitives/narrow.ts';
import { isMergePlaceholder, type MergePlaceholder } from '../primitives/merge.ts';
import { isRenamePlaceholder, type RenamePlaceholder } from '../primitives/rename.ts';
import { VerbRefusal } from '../verbs/copy.ts';
import type { GroupPlaceholder } from '../primitives/group.ts';
import { clearedEmptyChoices, clearedEmptyChoicesWithin, emptyChoicesAt, emptyChoicesWithin, withAnnotations, withEmptyChoices, withHoistedAnnotation, withOwnAnnotations, withoutEmptyChoices, withoutSourceKeys } from '../annotations.ts';
import type { RuleAnnotationsShape } from '@semmetree/model/annotations';
import { wireRenameLift, wireWithPatchSites, wireRecordBindingEffect, wireHasAuthoredRule, wireIsBaseSupertype, wireSymbols, wireRegisterMintedRule, wireGetCurrentRuleKind, wireGetFieldOwner, wireGetCurrentDollar, wireIsExtraRule, wireRegisterFlattenedParent, wireHasDeposit, wireDeclareRuleBody, wireDepositTextToken, wireApplyingEntries, wireIsApplyingEntries, wireIsInlineWrite, wireIsInsideCopy, wireNoteInlineWrite, wireTextTokenBody, wireTextTokenOf, wireAutomaticVariants, wireRecordPatchSite, wireQueueLead, wireQueueNarrow, wireQueueMerge, wireQueueRename, wireRefuse, wireWarn, wireInfo, wireAliasTargetIssue, wireSiteFlipIssue, wireBindingEffectCount, wireRecordSiteAlias, wireCopyOf, wireAliasSite, wireRuleBody, wireElementSlotOf, wireLiftRenamedTo, wireSetLiftBody, wireAtomic, wireEntry, makeSimpleDollarProxy, type PatchSite, wireRecordRenamedField } from '../wire/wire.ts';
import { polymorphVisibleName } from '../arm-names.ts';
import {
	isFieldLike,
	isEnrichShapedFieldWrapper,
	isPrecWrapper,
	isWrapperType,
	isSeqType,
	isChoiceType,
	isPlainRepeatType,
	isSymbolType,
	isSymbolLike
} from '../../types/runtime-shapes.ts';
import { type RuntimeRule } from '@semmetree/model/runtime-shapes';
import { type FieldLike } from '../../types/runtime-shapes.ts';
import { droppedEmptyChoices, flattenedListBody, isArmChoice, isBlank, isEmptyChoice, isHiddenKind, lexesAsOneToken, mintAddsNodeLevel, matchesEmpty, mintedBodyPrecs, optionalContentOf, peelPrecs, unwrapPrec, withOptionalContent } from '../rule-patterns.ts';
import { isParserHiddenName } from '@semmetree/model/rule-patterns';
import { nativeRuleFn } from '../enrich.ts';
import { carriedLabel, relabelledArm, withAuthoredLabel, withoutAutomaticVariants, withoutLabel } from '../automatic-variants.ts';

function withVariantAnnotation(rule: unknown, variantName: string, parentKind: string, isDefault: boolean): RuntimeRule {
	return withAuthoredLabel(rule as RuntimeRule, { variant: variantName, variantOf: parentKind, ...(isDefault ? { default: true } : {}) });
}

function isDefaultArm(arm: unknown): boolean {
	const node = arm as { type?: string; content?: { annotations?: RuleAnnotationsShape }; annotations?: RuleAnnotationsShape } | undefined;
	const annotations = node?.type === 'ALIAS' ? node.content?.annotations : node?.annotations;
	return annotations?.default === true;
}

function symbolRef(name: string): RuntimeRule {
	return nativeRuleFn<(name: string) => RuntimeRule>('sym', 'symbol')(name);
}

function ruleRef(ruleName: string, nodeName: string): RuntimeRule {
	if (ruleName === nodeName) return symbolRef(nodeName);
	const alias = nativeRuleFn<(content: unknown, value: unknown) => RuntimeRule>('alias');
	return alias(symbolRef(ruleName), symbolRef(nodeName));
}

export type PatchValue =
	| RuntimeRule
	| FieldPlaceholder
	| AliasPlaceholder
	| RulePlaceholder
	| VariantPlaceholder
	| ArmDefaultPlaceholder
	| PreferencePlaceholder
	| GroupPlaceholder
	| FlattenPlaceholder
	| RegexPlaceholder
	| NarrowPlaceholder
	| LeadPlaceholder
	| RenamePlaceholder
	| MergePlaceholder
	| RefinePlaceholder
	| ReplacingFn;

type PatchSet = Record<number | string, PatchValue>;

export function transform<_Base = unknown>(original: RuntimeRule, ...patchSets: PatchSet[]): RuntimeRule {
	return transformBeside([], original, patchSets);
}

function transformBeside(inlineLabels: readonly string[], original: RuntimeRule, patchSets: readonly PatchSet[]): RuntimeRule {
	const variantKeys = [...inlineLabels, ...patchSets.flatMap((patches) => partitionPatchesByVariant(patches).variantEntries.map(([key]) => key))];
	let rule = original;
	for (const patches of patchSets) rule = applyPatchSet(rule, patches, variantKeys);
	return rule;
}

export function edit(previous: RuntimeRule, ...patchSets: PatchSet[]): RuntimeRule {
	return editedCopy(previous, (body) => transform(body, ...patchSets)) ?? transform(previous, ...patchSets);
}

export function replace(previous: RuntimeRule, path: string, rule: RuntimeRule | ReplacingFn): RuntimeRule {
	return edit(previous, { [path]: rule });
}

export function withDirectVariants(rule: unknown, ...sets: readonly PatchSet[]): unknown {
	const entries: [string, VariantPlaceholder][] = [];
	const stripped = stripDirectVariants(rule, [], entries);
	const edited = sets.length === 0 ? stripped : wireApplyingEntries(() => transformBeside(entries.map(([key]) => key), stripped as RuntimeRule, sets));
	return entries.length === 0 ? edited : transform(edited as RuntimeRule, Object.fromEntries(entries));
}

function stripDirectVariants(rule: unknown, path: readonly string[] | undefined, entries: [string, VariantPlaceholder][]): unknown {
	if (!rule || typeof rule !== 'object') return rule;
	const label = directVariantOf(rule);
	if (label !== undefined) {
		if (path === undefined) throw new Error(`variant('${label.name}', rule): the arm is under a wrapper a path cannot address; write it as an edits entry`);
		entries.push([path.length === 0 ? '.' : path.join('/'), label]);
	}
	const node = rule as { type?: string; name?: string; members?: unknown[]; content?: unknown };
	const members = node.members?.map((member, i) => stripDirectVariants(member, path === undefined ? undefined : [...path, String(i)], entries));
	const contentPath = path === undefined ? undefined : isPrecWrapper(rule as { type: string }) ? path : node.type === 'FIELD' ? [...path, `${node.name}:`] : undefined;
	const content = node.content === undefined ? undefined : stripDirectVariants(node.content, contentPath, entries);
	if (label === undefined && members === undefined && content === node.content) return rule;
	const copy = { ...node, ...(members === undefined ? {} : { members }), ...(node.content === undefined ? {} : { content }) };
	return label !== undefined || wireIsInlineWrite(rule) ? wireNoteInlineWrite(copy) : copy;
}

export const PATH_MODE_PLACEHOLDERS = ['alias', 'rule', 'variant', 'default', 'group', 'flatten', 'regex', 'narrow', 'lead', 'rename', 'merge', 'refine'] as const;

const isPathModePlaceholder = (value: unknown): boolean =>
	typeof value === 'object' && value !== null && (PATH_MODE_PLACEHOLDERS as readonly unknown[]).includes((value as { readonly __semmetreePlaceholder?: unknown }).__semmetreePlaceholder);

function applyPatchSet(rule: RuntimeRule, patches: PatchSet, variantKeys: readonly string[]): RuntimeRule {
	recordPatchSites(patches);
	const hasPathKeys = requiresPathMode(patches);
	const hasPathModeValue = Object.values(patches).some((v) => typeof v === 'function' || isPathModePlaceholder(v));
	if (hasPathKeys || hasPathModeValue) return applyPathPatches(rule, patches, variantKeys);
	return appliedAtSite(Object.keys(patches).join(', '), () => applyFlatPatches(rule, patches as Record<number | string, RuntimeRule>)) ?? rule;
}

function appliedAtSite(key: string, apply: () => RuntimeRule): RuntimeRule | undefined {
	return refusedAtSite(key, () => refuseSplitDisplays(apply()));
}

function refusedAtSite<T>(key: string, apply: () => T): T | undefined {
	try {
		return wireEntry(apply);
	} catch (error) {
		const refusal = siteRefusalOf(error);
		if (refusal === undefined) throw error;
		const owner = wireGetCurrentRuleKind() ?? '';
		wireRefuse({
			code: refusal.code,
			ownerKind: owner,
			message: `edits: '${owner}' at '${key}': ${refusal.reason}`,
			details: { kind: owner, path: key, ...refusal.details }
		});
		return undefined;
	}
}

function siteRefusalOf(error: unknown): VerbRefusal | undefined {
	if (error instanceof VerbRefusal) return error;
	return error instanceof ApplyPathSkip ? new VerbRefusal('edit-site-missing', error.message) : undefined;
}

function recordPatchSites(patches: PatchSet): void {
	for (const site of patchSitesOf(Object.entries(patches))) wireRecordPatchSite(site);
}

function patchSitesOf(entries: ReadonlyArray<readonly [string, PatchValue]>): PatchSite[] {
	const ownerKind = wireGetCurrentRuleKind();
	return ownerKind === null ? [] : entries.flatMap(([path, value]) => (isRefinePlaceholder(value) ? [] : [{ ownerKind, path, ...patchFormOf(value) }]));
}

function refuseBlankSite(patch: PatchValue, member: RuntimeRule): void {
	if (member.type !== 'BLANK') return;
	const { form, name } = patchFormOf(patch);
	if (form === 'literal' || form === 'rule' || (isFieldLike(patch) && !isFieldPlaceholder(patch))) return;
	throw blankSiteSkip(form, name);
}

function patchFormOf(value: PatchValue): Pick<PatchSite, 'form' | 'name'> {
	if (isRulePlaceholder(value)) return { form: 'rule', name: value.name };
	if (isFieldPlaceholder(value)) return { form: 'field', name: value.name };
	if (isAliasPlaceholder(value)) return { form: 'alias', name: value.name };
	if (isVariantPlaceholder(value)) return { form: 'variant', name: value.name };
	if (isArmDefault(value)) return { form: 'default' };
	if (isGroupPlaceholder(value)) return { form: 'group' };
	if (isFlattenPlaceholder(value)) return { form: 'flatten' };
	if (isRegexPlaceholder(value)) return { form: 'regex' };
	if (isRefinePlaceholder(value)) return { form: 'refine' };
	if (isNarrowPlaceholder(value)) return { form: 'narrow' };
	if (isLeadPlaceholder(value)) return { form: 'lead' };
	if (isRenamePlaceholder(value)) return { form: 'rename', name: value.to };
	if (isMergePlaceholder(value)) return { form: 'merge', name: value.name };
	if (isPreference(value)) return { form: 'preference' };
	if (isFieldLike(value)) return { form: 'field', name: value.name };
	return { form: 'literal' };
}

function requiresPathMode(patches: PatchSet): boolean {
	return Object.keys(patches).some((k) => !/^\d+$/.test(k));
}

function applyPathPatches(original: RuntimeRule, patches: Record<number | string, PatchValue>, variantKeys: readonly string[]): RuntimeRule {
	const { variantEntries, otherEntries } = partitionPatchesByVariant(patches);
	let rule = original;
	for (const [key, value] of descendantsFirst(otherEntries)) {
		if (isNarrowPlaceholder(value)) {
			wireQueueNarrow(value, key);
			continue;
		}
		const dotOnly = dotOnlyEntryOf(value);
		if (dotOnly !== undefined && key !== '.') {
			refuseOffDotEntry(dotOnly, key);
			continue;
		}
		if (isLeadPlaceholder(value)) {
			wireQueueLead(value);
			continue;
		}
		if (isRenamePlaceholder(value)) {
			wireQueueRename(value);
			continue;
		}
		if (isMergePlaceholder(value)) {
			wireQueueMerge(value);
			continue;
		}
		const segments = parsePath(key);
		const current = rule;
		rule =
			appliedAtSite(key, () => {
				if (isArmDefault(value)) assertChoiceArmPath(current, key, segments);
				const applied = wireWithPatchSites(patchSitesOf([[key, value]]), () =>
					applyPath(current, segments, (member, enclosing) => resolveAt(value, member, key, enclosing))
				);
				return isArmDefault(value) ? clearSiblingDefaults(applied, segments) : applied;
			}) ?? current;
	}
	const claimed = Object.hasOwn(patches, EVERY_ARM_KEY) ? claimedArms(original, Object.keys(patches).filter((key) => key !== EVERY_ARM_KEY && key !== '.')) : new Set<number>();
	return variantEntries.length > 0 ? applyVariantPatches(rule, variantEntries, variantKeys, claimed) : rule;
}

const DOT_ONLY_ENTRIES = {
	refine: 'the rule itself',
	lead: 'the list kind itself',
	rename: 'the kind itself',
	merge: 'the kind itself'
} as const;

type DotOnlyEntry = keyof typeof DOT_ONLY_ENTRIES;

function dotOnlyEntryOf(value: PatchValue): DotOnlyEntry | undefined {
	if (isRefinePlaceholder(value)) return 'refine';
	if (isLeadPlaceholder(value)) return 'lead';
	if (isRenamePlaceholder(value)) return 'rename';
	if (isMergePlaceholder(value)) return 'merge';
	return undefined;
}

function refuseOffDotEntry(entry: DotOnlyEntry, key: string): void {
	const owner = wireGetCurrentRuleKind() ?? '';
	wireRefuse({
		code: 'edit-entry-invalid',
		ownerKind: owner,
		message: `edits: '${owner}': a ${entry} entry applies at '.', ${DOT_ONLY_ENTRIES[entry]}, not at '${key}'`,
		details: { kind: owner, path: key }
	});
}

function clearSiblingDefaults(rule: RuntimeRule, segments: readonly PathSegment[]): RuntimeRule {
	const last = segments[segments.length - 1];
	if (last?.kind !== 'index') return rule;
	const cleared = (parent: RuntimeRule): RuntimeRule => {
		if (enrichLiftArmOf(parent) !== null) return editGroupLift(parent, (body) => ({ rule: cleared(body), matched: true })).rule;
		const members = (parent as { members?: RuntimeRule[] }).members;
		if (members === undefined) return parent;
		return {
			...parent,
			members: members.map((m, i) => (i === memberIndex(last.value, members.length) || !isDefaultArm(m) ? m : dropDefault(m)))
		} as RuntimeRule;
	};
	return applyPath(rule, segments.slice(0, -1), cleared);
}

function dropDefault(rule: RuntimeRule): RuntimeRule {
	const strip = (node: RuntimeRule): RuntimeRule => {
		const { default: _drop, ...rest } = (((node as { annotations?: RuleAnnotationsShape }).annotations) ?? {}) as RuleAnnotationsShape & { default?: true };
		return { ...node, annotations: rest } as RuntimeRule;
	};
	const node = rule as { type?: string; content?: RuntimeRule };
	return node.type === 'ALIAS' && node.content !== undefined ? ({ ...rule, content: strip(node.content) } as RuntimeRule) : strip(rule);
}

function assertChoiceArmPath(rule: RuntimeRule, key: string, segments: readonly PathSegment[]): void {
	const parents: RuntimeRule[] = [];
	for (let depth = segments.length - 1; depth >= 0; depth--) {
		applyPath(rule, segments.slice(0, depth), (parent) => {
			parents.push(parent);
			return parent;
		});
		const { type } = parents.at(-1)!;
		if (isChoiceType(type)) break;
		if (!isSeqType(type) && !isFieldLike(parents.at(-1))) break;
	}
	const choice = parents.at(-1);
	const arms = choice !== undefined && isChoiceType(choice.type) ? (choice as unknown as { members: readonly RuntimeRule[] }).members.filter((arm) => !isBlank(arm)) : [];
	if (arms.length === 0 || (parents.length > 1 && arms.length === 1)) throw new Error(`arm.default: path '${key}' is not a choice arm — its parent is '${parents[0]?.type}'`);
}

function descendantsFirst<T>(entries: ReadonlyArray<readonly [string, T]>): Array<readonly [string, T]> {
	const keyed = entries.map((entry) => ({ entry, segments: parsePath(entry[0]).map((segment) => JSON.stringify(segment)) }));
	const encloses = (outer: (typeof keyed)[number], inner: (typeof keyed)[number]): boolean =>
		outer.segments.length < inner.segments.length && outer.segments.every((segment, i) => segment === inner.segments[i]);
	for (let i = 0; i < keyed.length; ) {
		const last = keyed.findLastIndex((other, j) => j > i && encloses(keyed[i]!, other));
		if (last < 0) {
			i++;
			continue;
		}
		keyed.splice(last, 0, ...keyed.splice(i, 1));
	}
	return keyed.map(({ entry }) => entry);
}

function partitionPatchesByVariant(patches: Record<number | string, PatchValue>): {
	variantEntries: Array<[string, VariantPlaceholder]>;
	otherEntries: Array<[string, PatchValue]>;
} {
	const variantEntries: Array<[string, VariantPlaceholder]> = [];
	const otherEntries: Array<[string, PatchValue]> = [];
	for (const entry of Object.entries(patches)) {
		const v = entry[1];
		if (isVariantPlaceholder(v)) variantEntries.push([entry[0], v]);
		else otherEntries.push(entry);
	}
	return { variantEntries, otherEntries };
}

type VariantEntry = [string, VariantPlaceholder];

function refuseVariantEntry(key: string, message: string): void {
	const owner = wireGetCurrentRuleKind() ?? '';
	wireRefuse({ code: 'edit-entry-invalid', ownerKind: owner, message: `edits: '${owner}' at '${key}': ${message}`, details: { kind: owner, path: key } });
}

function choiceArmKey(key: string): { readonly at: string; readonly arm: number } | undefined {
	const cut = key.lastIndexOf('/');
	const tail = key.slice(cut + 1);
	return /^-?\d+$/.test(tail) ? { at: cut < 0 ? '.' : key.slice(0, cut), arm: Number(tail) } : undefined;
}

function choiceAt(rule: RuntimeRule, at: string): RuntimeRule | undefined {
	const held: RuntimeRule[] = [];
	try {
		applyPath(rule, parsePath(at), (member) => {
			held.push(member);
			return member;
		});
	} catch (error) {
		if (!(error instanceof ApplyPathSkip)) throw error;
	}
	return held.length === 1 && isChoiceType(held[0]!.type) ? held[0] : undefined;
}

function isOtherArmOfChoice(rule: RuntimeRule, other: string, key: string): boolean {
	const [a, b] = [choiceArmKey(other), choiceArmKey(key)];
	if (a === undefined || a.at !== b?.at) return false;
	const choice = choiceAt(rule, a.at);
	if (choice === undefined) return false;
	const length = membersOf(choice).length;
	return memberIndex(a.arm, length) !== memberIndex(b.arm, length);
}

function admittedVariantEntries(rule: RuntimeRule, entries: ReadonlyArray<VariantEntry>): VariantEntry[] {
	const minted = new Map<string, readonly string[]>();
	return entries.filter(([key, value]) => {
		if (isBlankVariantName(value.name) && value.default !== true) {
			refuseVariantEntry(key, 'a blank variant name takes { default: true }');
			return false;
		}
		const name = variantMintName(value);
		const named = minted.get(name) ?? [];
		const gathers = !isBlankVariantName(value.name) && value.absent !== true && named.every((other) => isOtherArmOfChoice(rule, other, key));
		if (named.length > 0 && !gathers) {
			refuseVariantEntry(key, `variant '${name}' is already named at '${named[0]}'; one variant name takes one key, or the arms of one choice`);
			return false;
		}
		minted.set(name, [...named, key]);
		return true;
	});
}

function claimedArms(original: RuntimeRule, keys: ReadonlyArray<string>): ReadonlySet<number> {
	const { core } = peelPrecs(original);
	const members = isChoiceType(core.type) ? membersOf(core) : [];
	const claimed = new Set<number>();
	for (const key of keys) {
		const head = parsePath(key)[0];
		if (head === undefined) continue;
		if (head.kind === 'index') {
			claimed.add(memberIndex(head.value, members.length));
			continue;
		}
		const hit = new Set<RuntimeRule>();
		try {
			applyPath(original, [head], (member) => {
				hit.add(member);
				return member;
			});
		} catch (error) {
			if (!(error instanceof ApplyPathSkip)) throw error;
		}
		members.forEach((member, i) => {
			if (hit.has(member)) claimed.add(i);
		});
	}
	return claimed;
}

function everyArmEntries(rule: RuntimeRule, entries: ReadonlyArray<VariantEntry>, claimed: ReadonlySet<number>): VariantEntry[] {
	const every = entries.find(([key]) => key === EVERY_ARM_KEY);
	const keyed = entries.filter(([key]) => key !== EVERY_ARM_KEY);
	if (every === undefined) return keyed;
	const { precs, core } = peelPrecs(rule);
	const arms = precs.length === 0 && isChoiceType(core.type) ? membersOf(core).flatMap((_, i) => (claimed.has(i) ? [] : [i])) : [];
	if (arms.length === 0) {
		refuseVariantEntry(EVERY_ARM_KEY, 'the key names every arm of a choice that no other key names, and the rule has no such arm');
		return keyed;
	}
	return [...keyed, ...arms.map((arm): VariantEntry => [String(arm), every[1]])];
}

function sharedNameChoice(entries: ReadonlyArray<VariantEntry>): readonly [string, VariantEntry[]] | undefined {
	const byChoice = new Map<string, VariantEntry[]>();
	for (const entry of entries) {
		const armKey = entry[1].absent === true ? undefined : choiceArmKey(entry[0]);
		if (armKey !== undefined) byChoice.set(armKey.at, [...(byChoice.get(armKey.at) ?? []), entry]);
	}
	const shared = [...byChoice].filter(([, siblings]) => new Set(siblings.map(([, value]) => variantMintName(value))).size < siblings.length);
	return shared.sort(([a], [b]) => parsePath(b).length - parsePath(a).length)[0];
}

function gatherChoiceArms(choice: RuntimeRule, at: string, siblings: ReadonlyArray<VariantEntry>) {
	const members = membersOf(choice);
	const indexOf = ([key]: VariantEntry): number => memberIndex(choiceArmKey(key)!.arm, members.length);
	const keyAt = (position: number): string => (at === '.' ? String(position) : `${at}/${position}`);
	const armsOf = new Map<string, VariantEntry[]>();
	for (const entry of [...siblings].sort((a, b) => indexOf(a) - indexOf(b))) {
		const name = variantMintName(entry[1]);
		armsOf.set(name, [...(armsOf.get(name) ?? []), entry]);
	}
	const named = new Map(siblings.map((entry) => [indexOf(entry), armsOf.get(variantMintName(entry[1]))!]));
	const rebuilt: RuntimeRule[] = [];
	const placed = new Map<number, string>();
	const rekeyed = new Map<string, VariantEntry | null>();
	members.forEach((member, i) => {
		const arms = named.get(i);
		if (arms !== undefined && indexOf(arms[0]!) !== i) return;
		const position = rebuilt.length;
		if (arms === undefined || arms.length === 1) {
			placed.set(i, String(position));
			if (arms !== undefined) rekeyed.set(arms[0]![0], [keyAt(position), arms[0]![1]]);
			rebuilt.push(member);
			return;
		}
		const [first, ...rest] = arms;
		arms.forEach((entry, within) => placed.set(indexOf(entry), `${position}/${within}`));
		rekeyed.set(first![0], [keyAt(position), arms.some(([, value]) => value.default === true) ? { ...first![1], default: true as const } : first![1]]);
		for (const [key] of rest) rekeyed.set(key, null);
		rebuilt.push(reconstructContainer(choice, arms.map((entry) => members[indexOf(entry)]!)));
	});
	return { choice: reconstructContainer(choice, rebuilt), placed, rekeyed, length: members.length };
}

function keyThroughGathered(key: string, at: string, placed: ReadonlyMap<number, string>, length: number): string {
	const prefix = at === '.' ? '' : `${at}/`;
	if (!key.startsWith(prefix)) return key;
	const [head, ...rest] = key.slice(prefix.length).split('/');
	if (head === undefined || rest.length === 0 || !/^-?\d+$/.test(head)) return key;
	const moved = placed.get(memberIndex(Number(head), length));
	return moved === undefined ? key : [`${prefix}${moved}`, ...rest].join('/');
}

function gatheredVariantArms(rule: RuntimeRule, entries: ReadonlyArray<VariantEntry>): { rule: RuntimeRule; entries: VariantEntry[] } {
	const shared = sharedNameChoice(entries);
	if (shared === undefined) return { rule, entries: [...entries] };
	const [at, siblings] = shared;
	const gathered = gatherChoiceArms(choiceAt(rule, at)!, at, siblings);
	const next = entries.flatMap(([key, value]): VariantEntry[] => {
		const moved = gathered.rekeyed.get(key);
		if (moved === null) return [];
		return [moved ?? [keyThroughGathered(key, at, gathered.placed, gathered.length), value]];
	});
	return gatheredVariantArms(applyPath(rule, parsePath(at), () => gathered.choice), next);
}

function applyVariantPatches(
	original: RuntimeRule,
	authored: ReadonlyArray<VariantEntry>,
	variantKeys: readonly string[],
	claimed: ReadonlySet<number>
): RuntimeRule {
	const admitted = admittedVariantEntries(original, authored);
	const { rule, entries: variantEntries } = gatheredVariantArms(original, everyArmEntries(original, admitted, claimed));
	const ordered = [...variantEntries].sort(([a], [b]) => parsePath(b).length - parsePath(a).length);
	const sibling = refusedAtSites(ordered, () => tryHoistSiblingVariants(rule, ordered));
	const hoisted = sibling === undefined ? { rule, consumed: new Set(ordered.map(([key]) => key)) } : sibling;
	if (hoisted === null) {
		const absent = ordered.find(([, v]) => v.absent === true);
		if (absent !== undefined) {
			throw new Error(
				`variant('${absent[1].name}', { absent: true }) at '${absent[0]}' on '${wireGetCurrentRuleKind()}': the absent case only exists when the sibling variants hoist whole-arm (run with SMTREE_DEBUG=1 for the reason they did not)`
			);
		}
	}
	const inArms = hoisted === null ? entriesInUnnamedArms(rule, ordered, keysAfterGathering(variantKeys, authored, variantEntries)) : [];
	const deferred = new Set(inArms.map(([key]) => key));
	let result = hoisted ? hoisted.rule : rule;
	let place = (path: readonly PathSegment[]): readonly PathSegment[] => path;
	const applyEntry = ([key, value]: readonly [string, VariantPlaceholder]): void => {
		const segments = place(parsePath(key));
		const current = result;
		try {
			const applied = appliedAtSite(key, () =>
				wireWithPatchSites(patchSitesOf([[key, value]]), () =>
					applyPath(current, segments, (member, enclosing) => resolveAt(value, member, key, enclosing))
				)
			);
			if (applied !== undefined) result = value.default === true ? clearSiblingDefaults(applied, segments) : applied;
		} catch (error) {
			if (error instanceof Error) error.message = `${wireGetCurrentRuleKind()} patch ${key}: ${error.message}`;
			throw error;
		}
	};
	for (const entry of ordered) {
		if (!hoisted?.consumed.has(entry[0]) && !deferred.has(entry[0])) applyEntry(entry);
	}
	const armHoist = inArms.length === 0 ? null : wireWithPatchSites(patchSitesOf(inArms), () => hoistWithinArms(result, inArms));
	if (armHoist !== null) ({ rule: result, place } = armHoist);
	for (const entry of inArms) {
		if (!armHoist?.consumed.has(entry[0])) applyEntry(entry);
	}
	registerIfPureVariantChoice(result);
	return result;
}

function refusedAtSites<T>(entries: ReadonlyArray<readonly [string, PatchValue]>, apply: () => T): T | undefined {
	return wireWithPatchSites(patchSitesOf(entries), () => refusedAtSite(entries.map(([key]) => key).join(', '), apply));
}

function keysAfterGathering(variantKeys: readonly string[], authored: ReadonlyArray<VariantEntry>, gathered: ReadonlyArray<VariantEntry>): readonly string[] {
	const own = new Set(authored.map(([key]) => key));
	return [...variantKeys.filter((key) => key === EVERY_ARM_KEY || !own.has(key)), ...gathered.map(([key]) => key)];
}

function entriesInUnnamedArms(
	rule: RuntimeRule,
	entries: ReadonlyArray<[string, VariantPlaceholder]>,
	variantKeys: readonly string[]
): ReadonlyArray<[string, VariantPlaceholder]> {
	const { core } = peelPrecs(rule);
	if (!isChoiceType(core.type) || variantKeys.includes(EVERY_ARM_KEY)) return [];
	const armCount = membersOf(core).length;
	const armOf = (key: string): { arm: number; depth: number } | undefined => {
		const [head, ...rest] = parsePath(key);
		return head?.kind === 'index' ? { arm: memberIndex(head.value, armCount), depth: rest.length } : undefined;
	};
	const named = new Set(variantKeys.flatMap((key) => {
		const at = armOf(key);
		return at?.depth === 0 ? [at.arm] : [];
	}));
	return entries.filter(([key]) => {
		const at = armOf(key);
		return at?.depth === 2 && !named.has(at.arm);
	});
}

function hoistWithinArms(
	rule: RuntimeRule,
	entries: ReadonlyArray<[string, VariantPlaceholder]>
): { rule: RuntimeRule; consumed: Set<string>; place: (path: readonly PathSegment[]) => readonly PathSegment[] } | null {
	const { precs: precStack, core } = peelPrecs(rule);
	const arms = membersOf(core);
	const byArm = new Map<number, [string, VariantPlaceholder][]>();
	for (const entry of entries) {
		const head = parsePath(entry[0])[0] as { value: number };
		const arm = memberIndex(head.value, arms.length);
		byArm.set(arm, [...(byArm.get(arm) ?? []), entry]);
	}
	const consumed = new Set<string>();
	const hoistedArms = new Map<number, readonly RuntimeRule[]>();
	const erased: string[] = [];
	for (const [arm, armEntries] of byArm) {
		const lift = enrichLiftArmOf(arms[arm]!);
		const within = armEntries.map(([key, value]): [string, VariantPlaceholder] => [key.slice(key.indexOf('/') + 1), value]);
		const body = lift === null ? arms[arm]! : withoutVariantOf(lift.body, lift.name);
		const authored = new Map(within.map(([key], i) => [key, armEntries[i]![0]]));
		const hoisted = refusedAtSites(armEntries, () => tryHoistSiblingVariants(wrapMintedBody(body, precStack), within, true, (key) => authored.get(key) ?? key));
		if (hoisted === undefined) for (const [key] of armEntries) consumed.add(key);
		if (hoisted === undefined || hoisted === null) continue;
		if (lift !== null && lift.copy === undefined) wireSetLiftBody(lift.name, { type: 'BLANK' } as unknown as RuntimeRule);
		hoistedArms.set(arm, membersOf(hoisted.rule));
		erased.push(...emptyChoicesAt(hoisted.rule));
		for (const [key] of armEntries) consumed.add(key);
	}
	if (hoistedArms.size === 0) return consumed.size === 0 ? null : { rule, consumed, place: (path) => path };
	const place = (path: readonly PathSegment[]): readonly PathSegment[] => {
		const [head, ...rest] = path;
		if (head?.kind !== 'index') return path;
		const before = arms.slice(0, memberIndex(head.value, arms.length));
		return [{ ...head, value: before.reduce((at, _arm, i) => at + (hoistedArms.get(i)?.length ?? 1), 0) }, ...rest];
	};
	const flat = reconstructContainer(core, arms.flatMap((member, i) => hoistedArms.get(i) ?? [member]));
	return { rule: wrapInPrec(withEmptyChoices(flat, erased), precStack), consumed, place };
}

function withoutVariantOf(rule: RuntimeRule, owner: string): RuntimeRule {
	const node = rule as RuntimeRule & { annotations?: RuleAnnotationsShape & { variantOf?: string }; members?: RuntimeRule[]; content?: RuntimeRule };
	const { variantOf, ...kept } = node.annotations ?? {};
	return {
		...node,
		...(variantOf === owner ? { annotations: kept } : {}),
		...(node.members === undefined ? {} : { members: node.members.map((member) => withoutVariantOf(member, owner)) }),
		...(typeof node.content === 'object' ? { content: withoutVariantOf(node.content, owner) } : {})
	} as RuntimeRule;
}

function registerIfPureVariantChoice(rule: RuntimeRule): void {
	const parentKind = wireGetCurrentRuleKind();
	if (!parentKind || wireIsExtraRule(parentKind)) return;
	const core = unwrapPrec(rule);
	if (!isChoiceType(core.type)) return;
	const arms = membersOf(core);
	if (arms.length < 2 || !arms.every((arm) => isMintedVariantArm(arm, parentKind))) return;
	wireRegisterFlattenedParent(parentKind);
}

function isMintedVariantArm(arm: RuntimeRule, parentKind: string): boolean {
	const node = unwrapPrec(arm);
	const symbol = node as { type?: string; name?: string; annotations?: { variantOf?: string } };
	if (symbol.type !== 'SYMBOL' || typeof symbol.name !== 'string' || isParserHiddenName(symbol.name) || symbol.annotations?.variantOf !== parentKind) return false;
	return wireHasDeposit(symbol.name) || wireHasAuthoredRule(symbol.name);
}

interface SiblingVariantHoistPlan {
	readonly precStack: ReadonlyArray<RuntimeRule>;
	readonly body: (arm: RuntimeRule) => RuntimeRule;
	readonly choice: RuntimeRule;
	readonly choiceMembers: RuntimeRule[];
	readonly parsed: HoistVariantPath[];
	readonly lifted: ReadonlyArray<{ altIdx: number; lift: EnrichLiftArm }>;
	readonly erased: readonly string[];
	readonly armErased: ReadonlyMap<number, readonly string[]>;
}

function planSiblingVariantHoist(
	rule: RuntimeRule,
	variantEntries: ReadonlyArray<[string, VariantPlaceholder]>,
	onBail: (reason: string) => void = () => {},
	spliceSequences: boolean = false
): SiblingVariantHoistPlan | null {
	const bail = (reason: string): null => {
		onBail(reason);
		return null;
	};
	const { precStack, core } = peelPrecWrappersFromRule(rule);
	const t = core.type;
	if (!t) return bail('core rule has no type after prec peeling');
	if (!isSeqType(t)) return bail(`core rule type '${t}' is not seq/SEQ`);
	const absentEntries = variantEntries.filter(([, v]) => v.absent === true);
	const parsed = parseVariantPathsForHoist(
		variantEntries.filter(([, v]) => v.absent !== true),
		bail
	);
	if (parsed === null) return null;
	if (parsed.length === 0) return bail('no variant arms to hoist');
	const { site } = parsed[0]!;
	if (parsed.some((p) => p.site.through !== site.through))
		return bail('variant patches mix index and name:/M paths — hoist needs all siblings addressed the same way');
	const positions = parsed.map((p) => hoistPositionOf(p.site, core));
	const resolved = positions[0];
	if (resolved === undefined) return bail(`variant patch '${parsed[0]!.key}' reaches no choice through the rule's sequences, or names a field that is not the rule's only field of that name`);
	const { at, through } = resolved;
	const position = at.join('/');
	if (positions.some((p) => p?.at.join('/') !== position || p.through !== through))
		return bail(`variant patches target mixed choice positions (${positions.map((p) => p?.at.join('/')).join(',')}) — hoist needs all siblings at one choice`);
	const member = memberAt(core, at);
	const hoistChoice = hoistChoiceOf(member, resolved);
	if (!hoistChoice) return bail(`position ${position} is '${member?.type}', not a hoistable choice`);
	const { choice, choiceMembers, absent, place } = hoistChoice;
	const armCount = through === 'optional' ? choiceMembers.length - 1 : choiceMembers.length;
	for (const p of parsed) p.altIdx = memberIndex(p.altIdx, armCount);
	if (absentEntries.length > 1) return bail(`more than one absent variant declared (${absentEntries.map(([k]) => k).join(', ')})`);
	for (const [key, v] of absentEntries) {
		const segs = parsePath(key);
		const head = segs[0];
		const addressed = head?.kind === 'index' ? memberIndex(head.value, membersOf(core).length) : undefined;
		if (segs.length !== 1 || addressed === undefined || String(addressed) !== position)
			return bail(`absent variant '${v.name}' at '${key}' does not address the optional at ${position}`);
		if (absent === undefined) return bail(`absent variant '${v.name}' at '${key}' addresses a choice that is not optional`);
	}
	const declared = absentEntries[0];
	if (absent !== undefined && (through === 'optional' || declared !== undefined) && !parsed.some((p) => p.altIdx === absent.idx)) {
		parsed.push({
			key: declared?.[0] ?? absent.key,
			v: declared?.[1] ?? variant(ABSENT_VARIANT_NAME),
			site,
			altIdx: absent.idx
		});
	}
	const targeted = new Set(parsed.map((p) => p.altIdx));
	const lifted: { altIdx: number; lift: EnrichLiftArm }[] = [];
	for (const altIdx of choiceMembers.map((_, i) => i).filter((i) => !targeted.has(i))) {
		const lift = enrichLiftArmOf(choiceMembers[altIdx]!);
		if (lift === null) return bail(`arm ${altIdx} has no variant() and no enrich lift to carry it`);
		lifted.push({ altIdx, lift });
	}
	const placed = (arm: RuntimeRule): readonly RuntimeRule[] => {
		if (isBlank(arm)) return [];
		const member = place(withoutLabel(arm));
		return spliceSequences && isSeqType(member.type) ? membersOf(member) : [member];
	};
	const body = (arm: RuntimeRule): RuntimeRule => replaceAt(core, at, placed(arm));
	const emptyArm = choiceMembers.findIndex((arm) => matchesEmpty(body(arm)));
	if (emptyArm >= 0) return bail(`arm ${emptyArm} would hoist to a variant that matches the empty string`);
	const bareArm = choiceMembers.findIndex((arm) => variantBranchIsUnmaterializable(body(arm)));
	if (bareArm >= 0) return bail(`arm ${bareArm} would hoist to a variant with no token of its own and at most one named child`);
	const held = through === 'optional' ? optionalContentOf(member!)! : choice;
	const armErased = new Map<number, string[]>();
	const carry = (arm: number, records: readonly string[]): void => void armErased.set(arm, [...(armErased.get(arm) ?? []), ...records]);
	choiceMembers.forEach((arm, i) => {
		if (isEmptyChoice(arm)) carry(i, emptyChoicesWithin(arm));
	});
	const dropped = through === 'optional' ? droppedEmptyChoices(member!).flatMap((i) => emptyChoicesWithin(membersOf(member!)[i])) : [];
	if (absent !== undefined) carry(absent.idx, dropped);
	const erased = [...emptyChoicesAt(member), ...(held === member ? [] : emptyChoicesAt(held)), ...(absent === undefined ? dropped : [])];
	return { precStack, body, choice, choiceMembers, parsed, lifted, erased, armErased };
}

function hoistPositionOf(site: HoistSite, core: RuntimeRule): HoistPosition | undefined {
	if (site.through === 'field') {
		const at = namedFieldCount(core, site.field) === 1 ? fieldPathOf(core, site.field) : undefined;
		return at === undefined ? undefined : { at, through: 'field' };
	}
	const prefix = site.at.slice(0, -1);
	const step = site.at[site.at.length - 1]!;
	const parent = memberAt(core, prefix);
	if (parent === undefined) return undefined;
	if (prefix.length > 0 && optionalContentAt(parent, step) !== undefined) return { at: prefix, through: 'optional' };
	const sequence = peelPrecs(parent).core;
	return isSeqType(sequence.type) ? { at: [...prefix, memberIndex(step, membersOf(sequence).length)], through: 'choice' } : undefined;
}

function fieldPathOf(seq: RuntimeRule, field: string): readonly number[] | undefined {
	const members = membersOf(seq);
	for (let i = 0; i < members.length; i++) {
		const member = members[i]!;
		if (isFieldLike(member) && member.name === field) return [i];
		const inner = isSeqType(member.type) ? fieldPathOf(member, field) : undefined;
		if (inner !== undefined) return [i, ...inner];
	}
	return undefined;
}

function memberAt(seq: RuntimeRule, at: readonly number[]): RuntimeRule | undefined {
	return at.reduce<RuntimeRule | undefined>((node, i) => {
		const sequence = node === undefined ? undefined : peelPrecs(node).core;
		return sequence !== undefined && isSeqType(sequence.type) ? membersOf(sequence)[i] : undefined;
	}, seq);
}

function replaceAt(seq: RuntimeRule, at: readonly number[], replacement: readonly RuntimeRule[]): RuntimeRule {
	const { precs, core } = peelPrecs(seq);
	if (precs.length > 0) return wrapInPrec(replaceAt(core, at, replacement), precs);
	const [i, ...rest] = at;
	const members = membersOf(seq);
	const next = rest.length === 0 ? replacement : [replaceAt(members[i!]!, rest, replacement)];
	return reconstructContainer(
		seq,
		members.flatMap((member, k) => (k !== i ? [member] : next))
	);
}

interface HoistChoice {
	readonly choice: RuntimeRule;
	readonly choiceMembers: RuntimeRule[];
	readonly absent: { readonly idx: number; readonly key: string } | undefined;
	readonly place: (arm: RuntimeRule) => RuntimeRule;
}

function hoistChoiceOf(rule: RuntimeRule | undefined, site: HoistPosition): HoistChoice | null {
	if (!rule) return null;
	if (site.through === 'field') {
		const content = isFieldLike(rule) ? contentOf(rule) : undefined;
		if (content === undefined || !isChoiceType(content.type)) return null;
		return { choice: content, choiceMembers: [...membersOf(content)], absent: undefined, place: (arm) => reconstructWrapper(rule, arm) };
	}
	const place = (arm: RuntimeRule): RuntimeRule => arm;
	const key = site.at.join('/');
	const blank = { type: 'BLANK' } as unknown as RuntimeRule;
	const synthesized = (members: RuntimeRule[]): HoistChoice => ({ choice: { type: 'CHOICE', members } as unknown as RuntimeRule, choiceMembers: members, absent: { idx: members.length - 1, key }, place });
	if (site.through === 'optional') {
		const content = optionalContentOf(rule);
		return content !== undefined && isChoiceType(content.type) ? synthesized([...membersOf(content), blank]) : null;
	}
	if (rule.type === 'OPTIONAL') return synthesized([contentOf(rule), blank]);
	if (!isChoiceType(rule.type)) return null;
	const members = [...membersOf(rule)];
	const blanks = members.flatMap((member, idx) => (isBlank(member) ? [idx] : []));
	if (blanks.length > 1) return null;
	return { choice: rule, choiceMembers: members, absent: blanks.length === 0 ? undefined : { idx: blanks[0]!, key }, place };
}

function optionalContentAt(rule: RuntimeRule, step: number): RuntimeRule | undefined {
	const content = optionalContentOf(rule);
	if (content === undefined) return undefined;
	if (rule.type === 'OPTIONAL') return step === 0 ? content : undefined;
	const members = membersOf(rule);
	return members[memberIndex(step, members.length)] === content ? content : undefined;
}

function tryHoistSiblingVariants(
	rule: RuntimeRule,
	variantEntries: ReadonlyArray<[string, VariantPlaceholder]>,
	spliceSequences: boolean = false,
	authoredKey: (key: string) => string = (key) => key
): { rule: RuntimeRule; consumed: Set<string> } | null {
	const { bail } = peelPrecWrappersFromRule(rule);
	const parentKind = wireGetCurrentRuleKind();
	if (!parentKind) return bail('no current rule kind (variant()/transform() called outside rule callback?)');
	const plan = planSiblingVariantHoist(rule, variantEntries, (reason) => bail(reason), spliceSequences);
	if (plan === null) return null;
	if (wireIsExtraRule(parentKind)) return bail(`'${parentKind}' is an extra; a non-token rule may not appear inside an extra`);
	const authored = plan.parsed.map((p) => polymorphVisibleName(parentKind, variantMintName(p.v))).find((name) => wireHasAuthoredRule(name));
	if (authored !== undefined) return bail(`'${authored}' is an authored rule and would not carry the hoisted scaffolding`);
	const hoisted = buildHoistedVariants(plan, parentKind, authoredKey);
	return { ...hoisted, rule: withEmptyChoices(clearedEmptyChoices(hoisted.rule), plan.erased) };
}

function peelPrecWrappersFromRule(rule: RuntimeRule): {
	bail: (reason: string) => null;
	precStack: RuntimeRule[];
	core: RuntimeRule;
} {
	const dbg = typeof process !== 'undefined' ? process?.env?.SMTREE_DEBUG : undefined;
	const kindFor = wireGetCurrentRuleKind() ?? '(unknown)';
	const bail = (reason: string): null => {
		if (dbg) console.error(`[semmetree] hoist skipped on '${kindFor}': ${reason}`);
		return null;
	};
	const { precs: precStack, core } = peelPrecs(rule);
	return { bail, precStack, core };
}

type HoistSite = { readonly through: 'index'; readonly at: readonly number[] } | { readonly through: 'field'; readonly field: string };

interface HoistPosition {
	readonly at: readonly number[];
	readonly through: 'choice' | 'optional' | 'field';
}

interface HoistVariantPath {
	key: string;
	v: VariantPlaceholder;
	site: HoistSite;
	altIdx: number;
}

function parseVariantPathsForHoist(
	variantEntries: ReadonlyArray<[string, VariantPlaceholder]>,
	bail: (reason: string) => null
): HoistVariantPath[] | null {
	const parsed: HoistVariantPath[] = [];
	for (const [key, v] of variantEntries) {
		const path = hoistPathOf(key, v, parsePath(key));
		if (path === null) return bail(`variant patch '${key}' is neither an index path nor name:/M through a field`);
		parsed.push(path);
	}
	return parsed;
}

function hoistPathOf(key: string, v: VariantPlaceholder, segs: readonly PathSegment[]): HoistVariantPath | null {
	const [head, second] = segs;
	if (segs.length === 2 && head?.kind === 'fieldName' && second?.kind === 'index') return { key, v, site: { through: 'field', field: head.name }, altIdx: second.value };
	if (segs.length < 2 || segs.some((seg) => seg.kind !== 'index')) return null;
	const indices = segs.map((seg) => (seg as { value: number }).value);
	return { key, v, site: { through: 'index', at: indices.slice(0, -1) }, altIdx: indices[indices.length - 1]! };
}

function buildHoistedVariants(plan: SiblingVariantHoistPlan, parentKind: string, authoredKey: (key: string) => string): { rule: RuntimeRule; consumed: Set<string> } {
	const { precStack, body, choice, choiceMembers, parsed, lifted } = plan;
	const hoist = (altContent: RuntimeRule): RuntimeRule => wrapVariantBodyInParentPrec(withHoistedAnnotation(body(altContent)), precStack);
	const refs: { altIdx: number; ref: RuntimeRule; name: string; declaredDefault: boolean }[] = [];
	for (const p of parsed) {
		const resolvedAlt = memberIndex(p.altIdx, choiceMembers.length);
		const altMember = choiceMembers[resolvedAlt]!;
		refuseSameSite(altMember, p.key);
		const name = polymorphVisibleName(parentKind, variantMintName(p.v));
		const lift = enrichLiftArmOf(altMember);
		if (lift !== null && lift.copy === undefined) wireRenameLift(lift.name, name, true);
		wireWithPatchSites(patchSitesOf([[authoredKey(p.key), p.v]]), () => wireRegisterMintedRule(name, name, hoist(lift === null ? altMember : lift.body)));
		refs.push({
			altIdx: resolvedAlt,
			ref: withEmptyChoices(withVariantAnnotation(symbolRef(name), p.v.name, variantOwnerKind(parentKind, p.v), p.v.default === true || isDefaultArm(altMember)), plan.armErased.get(resolvedAlt) ?? []),
			name,
			declaredDefault: p.v.default === true
		});
	}
	for (const { altIdx, lift } of lifted) {
		const hoisted = hoist(lift.body);
		refs.push({ altIdx, ref: editGroupLift(choiceMembers[altIdx]!, () => ({ rule: hoisted, matched: true })).rule, name: lift.name, declaredDefault: false });
	}
	refs.sort((a, b) => a.altIdx - b.altIdx);
	const rebuilt = reconstructContainer(
		choice,
		refs.map((r) => r.ref)
	);
	const declared = refs.flatMap((r, i) => (r.declaredDefault ? [i] : []));
	const newChoice = declared.length === 1 ? clearSiblingDefaults(rebuilt, [{ kind: 'index', value: declared[0]! }]) : rebuilt;
	return { rule: newChoice, consumed: new Set(parsed.map((p) => p.key)) };
}

const membersOf = (r: RuntimeRule): RuntimeRule[] => (r as unknown as { members: RuntimeRule[] }).members;
const contentOf = (r: RuntimeRule): RuntimeRule => (r as unknown as { content: RuntimeRule }).content;

function isHiddenTerminal(name: string): boolean {
	const symbols = wireSymbols();
	return symbols !== undefined && symbols.isTerminal(name) && symbols.isHidden(name);
}

function countBodyAnchors(rule: RuntimeRule): { tokens: number; named: number } {
	const t = rule.type;
	if (t === 'STRING' || t === 'PATTERN' || t === 'TOKEN') return { tokens: 1, named: 0 };
	if (t === 'SYMBOL') return isSymbolLike(rule) && isHiddenTerminal(rule.name) ? { tokens: 1, named: 0 } : { tokens: 0, named: 1 };
	if (isBlank(rule)) return { tokens: 0, named: 0 };
	if (isSeqType(rule.type) || isChoiceType(rule.type)) {
		return membersOf(rule).reduce(
			(acc, m) => {
				const c = countBodyAnchors(m);
				return { tokens: acc.tokens + c.tokens, named: acc.named + c.named };
			},
			{ tokens: 0, named: 0 }
		);
	}
	const content = (rule as { content?: RuntimeRule }).content;
	if (content && typeof content === 'object') return countBodyAnchors(content);
	return { tokens: 0, named: 0 };
}

interface EnrichLiftArm extends GroupLift {
	readonly body: RuntimeRule;
	readonly symbol: { type?: string; name?: string };
}

function enrichLiftArmOf(member: RuntimeRule): EnrichLiftArm | null {
	const t = (member as { type?: string }).type;
	if (t !== 'ALIAS' && t !== 'SYMBOL') return null;
	const symbol = (t === 'SYMBOL' ? member : (member as { content?: unknown }).content) as { type?: string; name?: string } | undefined;
	if (symbol?.type !== 'SYMBOL' || typeof symbol.name !== 'string' || !isEnrichGroupLiftSymbol(symbol as RuntimeRule)) {
		return null;
	}
	const lift = groupLiftOf(symbol as RuntimeRule, wireLiftRenamedTo(symbol.name) ?? symbol.name);
	const body = lift?.body;
	return lift === undefined || body === undefined ? null : { ...lift, body, symbol };
}

function renameEnrichLift(
	member: RuntimeRule,
	lift: EnrichLiftArm,
	ruleName: string,
	nodeName: string
): RuntimeRule {
	wireRegisterMintedRule(ruleName, nodeName, wireIsBaseSupertype(lift.name) ? lift.body : withHoistedAnnotation(lift.body));
	if (lift.copy === undefined) wireRenameLift(lift.name, ruleName);
	if (ruleName === nodeName) return { ...lift.symbol, name: nodeName } as unknown as RuntimeRule;
	if ((member as { type?: string }).type !== 'ALIAS') return ruleRef(ruleName, nodeName);
	return {
		...(member as object),
		content: { ...lift.symbol, name: ruleName },
		value: nodeName
	} as unknown as RuntimeRule;
}

function hiddenSymbolOf(rule: RuntimeRule): RuntimeRule | undefined {
	const r = rule as { type?: string; content?: RuntimeRule };
	if (r.type === 'ALIAS') return isHiddenSymbol(r.content) ? r.content : undefined;
	return isHiddenSymbol(rule) && !mintAddsNodeLevel(wireRuleBody(rule.name), wireIsBaseSupertype(rule.name)) ? rule : undefined;
}

function reportVariantNamesNoKind(variant: string, owner: string, path: string, member: RuntimeRule): void {
	const supertype = isHiddenSymbol(member);
	const reason = supertype
		? `'${member.name}' is a supertype, and a kind over it would add a node level`
		: 'the arm is one named node with no token of its own, so tree-sitter makes no node for it';
	(supertype ? wireWarn : wireInfo)({
		code: 'variant-names-no-kind',
		ownerKind: owner,
		message: `variant('${variant}') at '${path}': ${reason}; the arm names no kind`,
		details: { kind: owner, variant, path }
	});
}

function isHiddenSymbol(rule: RuntimeRule | undefined): rule is RuntimeRule & { name: string } {
	const r = rule as { type?: string; name?: string } | undefined;
	return r?.type === 'SYMBOL' && typeof r.name === 'string' && isParserHiddenName(r.name);
}

function variantBranchIsUnmaterializable(rule: RuntimeRule): boolean {
	const { tokens, named } = countBodyAnchors(rule);
	return tokens === 0 && named <= 1;
}

function deField(rule: RuntimeRule): RuntimeRule {
	const inner = isFieldLike(rule) ? contentOf(rule) : rule;
	const stripPropagated = (r: RuntimeRule): RuntimeRule => {
		const { fieldName: _drop, ...rest } = r as Record<string, unknown>;
		const optional = optionalContentOf(rest as unknown as RuntimeRule);
		if (optional !== undefined) return withOptionalContent(rest as unknown as RuntimeRule, stripPropagated(optional));
		const content = (rest as { content?: RuntimeRule }).content;
		if (
			content &&
			typeof content === 'object' &&
			!isSeqType((rest as { type: string }).type) &&
			!isChoiceType((rest as { type: string }).type)
		) {
			return { ...rest, content: stripPropagated(content) } as unknown as RuntimeRule;
		}
		return rest as unknown as RuntimeRule;
	};
	return stripPropagated(inner);
}

function applyFlatPatches(original: RuntimeRule, patches: Record<number | string, RuntimeRule>): RuntimeRule {
	const t = original.type;
	if (isSeqType(t)) {
		return applyFlatPatchesToSeq(original, patches);
	}

	if (isChoiceType(t)) {
		const members = membersOf(original);
		let anyApplied = false;
		const newMembers = members.map((m) => {
			try {
				const patched = wireAtomic(() => applyFlatPatches(m, patches));
				anyApplied = true;
				return patched;
			} catch (e) {
				if (e instanceof ApplyPathSkip) return m;
				throw e;
			}
		});
		if (!anyApplied) {
			throw new ApplyPathSkip(
				`transform: flat-positional key(s) [${Object.keys(patches).join(', ')}] matched no choice arm out of ${members.length} — each arm was tried independently and none had all the target positions. Flat keys patch a position uniformly across every arm; they can't select ONE specific arm (a plain digit key on a choice does not mean "arm N"). To replace one specific arm, use path syntax instead (e.g. '${Object.keys(patches)[0]}' as a path segment, or '-1' for the last arm).`
			);
		}
		return reconstructContainer(original, newMembers);
	}

	if (isPrecWrapper(original)) {
		return applyFlatPatchesThroughPrec(original, patches);
	}

	if (isWrapperType(t)) {
		const newContent = applyFlatPatches(contentOf(original), patches);
		return reconstructWrapper(original, newContent);
	}

	throw new ApplyPathSkip(`transform: flat-positional key(s) [${Object.keys(patches).join(', ')}] index a SEQ's members, and ${t} holds no SEQ`);
}

function applyFlatPatchesThroughPrec(
	original: RuntimeRule,
	patches: Record<number | string, RuntimeRule>
): RuntimeRule {
	const newContent = applyFlatPatches(contentOf(original), patches);
	return reconstructPrec(original, newContent);
}

function applyFlatPatchesToSeq(original: RuntimeRule, patches: Record<number | string, RuntimeRule>): RuntimeRule {
	const members = [...membersOf(original)];
	for (const [key, patch] of Object.entries(patches)) {
		if (!/^\d+$/.test(key)) {
			throw new Error(
				`transform: invalid flat-positional key '${key}' — keys must be non-negative integers. Use path syntax ('0/1', '*') for nested addressing.`
			);
		}
		const index = Number(key);
		if (index >= members.length) {
			throw new ApplyPathSkip(
				`transform: index ${index} out of bounds in ${original.type} of length ${members.length}`
			);
		}
		members[index] = wireWithPatchSites(patchSitesOf([[key, patch]]), () => resolveAt(patch, members[index]!, key));
	}
	return reconstructContainer(original, members);
}

function resolveRulePlaceholder(patch: RulePlaceholder, key: string): RuntimeRule {
	const parentKind = wireGetCurrentRuleKind();
	if (!parentKind) throw new Error(`rule('${patch.name}'): no current rule kind — rule() must be used inside a rule callback`);
	const site = `${parentKind}/${key}`;
	const text = canonicalRuleText(patch.body(makeSimpleDollarProxy()));
	const prior = wireDeclareRuleBody(patch.name, text, site);
	if (prior !== undefined) throw new Error(`rule('${patch.name}'): bodies differ at ${prior} and ${site}`);
	return symbolRef(patch.name);
}

const wrapInPrec = (content: RuntimeRule, precStack?: readonly RuntimeRule[]): RuntimeRule =>
	wrapInPrecStack(content, precStack, reconstructPrec);

const wrapMintedBody = (body: RuntimeRule, enclosing?: readonly RuntimeRule[]): RuntimeRule => wrapInPrec(body, mintedBodyPrecs(body, enclosing ?? []));

function wrapVariantBodyInParentPrec(hoistedSeq: RuntimeRule, precStack: ReadonlyArray<RuntimeRule>): RuntimeRule {
	return wrapInPrec(hoistedSeq, precStack);
}

function rewritesText(patch: PatchValue): boolean {
	if (isRegexPlaceholder(patch)) return true;
	return !(
		isRulePlaceholder(patch) ||
		isFieldPlaceholder(patch) ||
		isFieldLike(patch) ||
		isArmDefault(patch) ||
		isGroupPlaceholder(patch) ||
		isFlattenPlaceholder(patch) ||
		isVariantPlaceholder(patch) ||
		isAliasPlaceholder(patch) ||
		isRefinePlaceholder(patch)
	);
}

function assertElementSlotName(fieldName: string, member: RuntimeRule): void {
	let node = member as { type: string; name?: string; content?: RuntimeRule };
	for (;;) {
		const inner = optionalContentOf(node as RuntimeRule) ?? (node.type !== 'ALIAS' && node.type !== 'TOKEN' && node.type !== 'IMMEDIATE_TOKEN' ? node.content : undefined);
		if (inner === undefined) break;
		node = inner as typeof node;
	}
	const slot = node.type === 'SYMBOL' && node.name !== undefined ? wireElementSlotOf(node.name) : undefined;
	if (slot !== undefined && slot !== fieldName) {
		throw new Error(`field('${fieldName}'): the elements of this repeat are '${node.name}', minted for the slot '${slot}'`);
	}
}

function replacingDollar(key: string): unknown {
	const dollar = wireGetCurrentDollar();
	if (dollar === undefined) throw new Error(`edits: the replacing function at '${key}' runs only inside a layer's rule callback, which gives it the layer's $`);
	return dollar;
}

function resolveAt(patch: PatchValue, member: RuntimeRule, key: string, enclosing?: readonly RuntimeRule[]): RuntimeRule {
	refuseSameSite(member, key);
	const since = wireBindingEffectCount();
	const resolved = resolvePatch(patch, member, key, enclosing);
	const aliasEdit = aliasEditOf(member, resolved);
	if (aliasEdit !== undefined) {
		refuseFlippedSite(aliasEdit, key);
		recordSiteAlias(aliasEdit, since);
	}
	return wireNoteInlineWrite(wireIsInsideCopy() && replacesMember(patch) ? carriedLabel(resolved, member) : resolved);
}

function replacesMember(patch: PatchValue): boolean {
	return typeof patch === 'function' || (typeof (patch as { type?: unknown }).type === 'string' && !('__semmetreePlaceholder' in patch));
}

interface SiteShape {
	readonly type?: unknown;
	readonly name?: unknown;
	readonly named?: unknown;
	readonly value?: unknown;
	readonly content?: SiteShape;
}

const siteShapeOf = (rule: RuntimeRule): SiteShape => (isEnrichShapedFieldWrapper(rule) ? rule.content : rule) as SiteShape;

function rootStorage(name: string): string {
	for (let copy = wireCopyOf(name); copy !== undefined; copy = wireCopyOf(name)) name = copy.source;
	return name;
}

function siteStorage(shape: SiteShape): string | undefined {
	const stored = shape.type === 'ALIAS' ? shape.content : shape;
	return isSymbolType(stored?.type) && typeof stored.name === 'string' ? rootStorage(stored.name) : undefined;
}

function siteDisplay(shape: SiteShape): string | undefined {
	if (isSymbolType(shape.type) && typeof shape.name === 'string') return shape.name;
	return shape.type === 'ALIAS' && shape.named === true && typeof shape.value === 'string' ? shape.value : undefined;
}

interface AliasEdit {
	readonly before: string;
	readonly after: string;
}

function aliasEditOf(member: RuntimeRule, resolved: RuntimeRule): AliasEdit | undefined {
	const replaced = siteShapeOf(member);
	const shown = siteShapeOf(resolved);
	if (shown.type !== 'ALIAS') return undefined;
	const storage = siteStorage(replaced);
	if (storage === undefined || storage !== siteStorage(shown)) return undefined;
	const before = siteDisplay(replaced);
	const after = siteDisplay(shown);
	return before === undefined || after === undefined ? undefined : { before, after };
}

function recordSiteAlias({ before, after }: AliasEdit, since: number): void {
	if (before === after) return;
	const site = wireAliasSite();
	wireRecordSiteAlias(since, { kind: 'alias', from: before, to: after, ...(site === undefined ? {} : { site }) });
}

function refuseFlippedSite({ before, after }: AliasEdit, key: string): void {
	const issue = wireSiteFlipIssue(before, after);
	if (issue === undefined) return;
	const owner = wireGetCurrentRuleKind() ?? '';
	wireRefuse({
		code: 'alias-target-invalid',
		ownerKind: owner,
		message: `edits: '${owner}' at '${key}': alias '${before}' → '${after}': ${issue}`,
		details: { kind: owner, from: before, to: after }
	});
}

function warnRewrittenPattern(was: string, now: string, key: string): void {
	const owner = wireGetCurrentRuleKind() ?? '';
	wireWarn({
		code: 'regex-pattern-rewritten',
		ownerKind: owner,
		message: `edits: '${owner}' at '${key}': regex() rewrites the pattern /${was}/ as /${now}/, which changes more than its groups; tree-sitter lexes the new pattern`,
		details: { kind: owner, path: key, was, now }
	});
}

function refuseSameSite(member: RuntimeRule, key: string): void {
	if (!wireIsApplyingEntries() || !wireIsInlineWrite(member)) return;
	const owner = wireGetCurrentRuleKind() ?? '';
	wireRefuse({
		code: 'edit-site-conflict',
		ownerKind: owner,
		message: `edits: '${owner}' at '${key}': the rule callback already edits this member inline`,
		details: { kind: owner, path: key }
	});
}

function resolvePatch(patch: PatchValue, originalMember: RuntimeRule, key: string, enclosing?: readonly RuntimeRule[]): RuntimeRule {
	const textToken = wireTextTokenOf(originalMember);
	if (textToken !== undefined && rewritesText(patch)) {
		const carried = emptyChoicesAt(originalMember);
		let kept: readonly string[] = [];
		wireDepositTextToken(textToken, (body) => {
			const out = resolvePatch(patch, withEmptyChoices(body, carried), key);
			if (carried.length === 0) return out;
			const within = new Set(emptyChoicesWithin(out));
			kept = carried.filter((record) => within.has(record));
			return clearedEmptyChoicesWithin(out, carried);
		});
		return withEmptyChoices(clearedEmptyChoices(originalMember), kept);
	}
	if (typeof patch === 'function') return resolvePatch(patch(replacingDollar(key), originalMember), originalMember, key, enclosing);
	refuseBlankSite(patch, originalMember);
	if (isRefinePlaceholder(patch)) return refine(originalMember, patch.forms, patch.default === undefined ? undefined : { default: patch.default });
	if (isRulePlaceholder(patch)) {
		return resolveRulePlaceholder(patch, key);
	}
	if (isFieldPlaceholder(patch)) {
		assertElementSlotName(patch.name, originalMember);
		recordFieldEffect(patch.name, originalMember);
		return resolveFieldPlaceholder(patch, originalMember, enclosing);
	}
	if (isFieldLike(patch)) {
		return withOwnAnnotations(patch, { fieldSource: 'override' }) as unknown as RuntimeRule;
	}
	if (isArmDefault(patch)) {
		return withAnnotations(originalMember, { default: true });
	}
	if (isGroupPlaceholder(patch)) {
		return withAnnotations(originalMember, { hoisted: true });
	}
	if (isFlattenPlaceholder(patch)) {
		return withAnnotations(originalMember, { flattened: true });
	}
	if (isRegexPlaceholder(patch)) {
		const { type, value } = originalMember as { type?: string; value?: string };
		if (type !== 'PATTERN') throw new Error(`regex(): the patched member is a '${type}', not a pattern`);
		if (!sameUpToGroups(value ?? '', patch.source)) warnRewrittenPattern(value ?? '', patch.source, key);
		return { ...originalMember, value: patch.source } as RuntimeRule;
	}
	if (isVariantPlaceholder(patch)) {
		if (textToken !== undefined) {
			const { annotations } = originalMember as RuntimeRule & { annotations?: RuleAnnotationsShape };
			const body = wireTextTokenBody(textToken) as RuntimeRule;
			const own = withoutEmptyChoices(withoutSourceKeys(annotations));
			const { annotations: _annotations, ...bare } = body as RuntimeRule & { annotations?: RuleAnnotationsShape };
			const faced = annotations === undefined ? body : withEmptyChoices((own === undefined ? bare : { ...bare, annotations: own }) as RuntimeRule, emptyChoicesAt(body));
			return resolvePatch(patch, withEmptyChoices(faced, emptyChoicesAt(originalMember)), key, enclosing);
		}
		const parentKind = wireGetCurrentRuleKind();
		if (!parentKind) {
			throw new Error(`variant('${patch.name}'): no current rule kind — variant() must be used inside a rule callback`);
		}
		const name = polymorphVisibleName(parentKind, variantMintName(patch));
		const annotated = (rule: unknown): RuntimeRule => withVariantAnnotation(rule, patch.name, variantOwnerKind(parentKind, patch), patch.default === true);
		const lift = enrichLiftArmOf(originalMember);
		if (lift !== null) return annotated(renameEnrichLift(originalMember, lift, name, name));
		const hidden = hiddenSymbolOf(originalMember);
		if (hidden !== undefined) {
			wireRegisterMintedRule(name, name, withHoistedAnnotation(hidden));
			return annotated(symbolRef(name));
		}
		if ((originalMember as { type?: string }).type === 'ALIAS') return annotated({ ...(originalMember as object), value: name });
		if (variantBranchIsUnmaterializable(originalMember)) {
			reportVariantNamesNoKind(patch.name, parentKind, key, originalMember);
			if (isFieldLike(originalMember)) return annotated(originalMember);
			const unfielded = deField(originalMember) as { annotations?: object };
			return annotated({ ...unfielded, annotations: { ...unfielded.annotations, fieldSource: 'override' } });
		}
		return annotated(registerAliasedVariant(name, name, originalMember, (body) => wrapMintedBody(body, enclosing)));
	}
	if (isAliasPlaceholder(patch)) {
		return resolveAliasPlaceholder(patch, originalMember, enclosing);
	}
	return patch as RuntimeRule;
}

function recordFieldEffect(name: string, member: RuntimeRule): void {
	const owner = wireGetFieldOwner();
	if (owner === null) return;
	const field = isFieldLike(member) ? member : findEnrichShapedFieldThroughTransparentWrappers(member)?.found;
	const wrapped = member as { type?: unknown; name?: unknown; value?: unknown; content?: unknown };
	const node = (wrapped.type === 'REPEAT' || wrapped.type === 'REPEAT1' ? wrapped.content : wrapped) as { type?: unknown; name?: unknown; value?: unknown };
	const from =
		field !== undefined ? `${(field as { name: string }).name}:`
		: node.type === 'SYMBOL' && typeof node.name === 'string' ? `${node.name}:`
		: node.type === 'STRING' && typeof node.value === 'string' ? JSON.stringify(node.value)
		: undefined;
	if (from !== undefined && from !== `${name}:`) wireRecordBindingEffect({ kind: 'segment', owner, from, to: `${name}:` });
}

function aliasInPlace(member: RuntimeRule, name: string): RuntimeRule {
	return alias(member as never, symbolRef(name) as never) as RuntimeRule;
}

export function recordAlias(from: string, to: string): void {
	const site = wireAliasSite();
	wireRecordBindingEffect({ kind: 'alias', from, to, ...(site === undefined ? {} : { site }) });
	refuseAliasTarget(from, to);
}

function refuseAliasTarget(from: string, to: string): void {
	const issue = wireAliasTargetIssue(to);
	if (issue === undefined) return;
	const owner = wireGetCurrentRuleKind() ?? '';
	wireRefuse({
		code: 'alias-target-invalid',
		ownerKind: owner,
		message: `edits: '${owner}': alias '${from}' → '${to}': ${issue}`,
		details: { kind: owner, from, to }
	});
}

function findEnrichShapedFieldThroughTransparentWrappers(
	node: unknown
): { found: FieldLike; reconstruct: (newInner: unknown) => unknown } | null {
	const r = node as Record<string, unknown>;
	if (!r || typeof r !== 'object' || typeof r.type !== 'string') return null;
	const optional = optionalContentOf(r as { type: string });
	const inner = optional ?? (isPrecWrapper(r as { type: string }) ? r.content : undefined);
	if (!inner || typeof inner !== 'object') return null;
	const rebuild = (newInner: unknown): unknown =>
		optional !== undefined ? withOptionalContent(r as { type: string }, newInner as { type: string }) : { ...r, content: newInner };
	if (isEnrichShapedFieldWrapper(inner)) return { found: inner, reconstruct: rebuild };
	const deeper = findEnrichShapedFieldThroughTransparentWrappers(inner);
	return deeper ? { found: deeper.found, reconstruct: (newInner: unknown) => rebuild(deeper.reconstruct(newInner)) } : null;
}

function unifyChoiceArmFieldNames(content: unknown, unifiedName: string): unknown {
	const r = content as Record<string, unknown>;
	if (!r || typeof r !== 'object' || !isArmChoice(r as { type: string })) return content;
	const members = r.members as unknown[] | undefined;
	if (!Array.isArray(members)) return content;
	let anyChanged = false;
	const newMembers = members.map((m) => {
		if (isFieldLike(m) && m.name !== unifiedName) {
			anyChanged = true;
			wireRecordRenamedField(m.name, unifiedName);
			return withOwnAnnotations({ ...m, name: unifiedName }, { fieldSource: 'override' });
		}
		return m;
	});
	if (!anyChanged) return content;
	return { ...r, members: newMembers };
}

function relabelUniformFieldSet(content: unknown, newName: string): unknown | null {
	const names = new Set<string>();
	let anyRepeatedOccurrence = false;
	let sawUnfieldedSymbol = false;
	const lifts = new Set<string>();
	const collect = (n: unknown, inRepeat: boolean): void => {
		if (!n || typeof n !== 'object') return;
		if (isFieldLike(n)) {
			names.add(n.name);
			if (inRepeat) anyRepeatedOccurrence = true;
			return;
		}
		if (isEnrichGroupLiftSymbol(n as RuntimeRule) && isHiddenKind((n as { name?: string }).name ?? '')) {
			const liftName = (n as { name?: string }).name;
			if (liftName !== undefined && !lifts.has(liftName) && readGroupLift(n as RuntimeRule, (body) => collect(body, inRepeat))) lifts.add(liftName);
			return;
		}
		const t = (n as { type?: string }).type;
		if (t === 'SYMBOL' || t === 'ALIAS') {
			sawUnfieldedSymbol = true;
			return;
		}
		const entersRepeat = inRepeat || t === 'REPEAT' || t === 'REPEAT1';
		const r = n as { members?: unknown[]; content?: unknown };
		if (Array.isArray(r.members)) {
			for (const m of r.members) collect(m, entersRepeat);
		} else if (r.content && typeof r.content === 'object') {
			collect(r.content, entersRepeat);
		}
	};
	collect(content, false);
	if (names.size !== 1 || names.has(newName) || !anyRepeatedOccurrence || sawUnfieldedSymbol) return null;
	const rewrite = (n: unknown): unknown => {
		if (!n || typeof n !== 'object') return n;
		if (isFieldLike(n)) {
			return withOwnAnnotations({ ...n, name: newName }, { fieldSource: 'override' });
		}
		if (isEnrichGroupLiftSymbol(n as RuntimeRule))
			return lifts.has((n as { name?: string }).name ?? '') ? editGroupLift(n as RuntimeRule, (body) => ({ rule: rewrite(body) as RuntimeRule, matched: true })).rule : n;
		const r = n as { members?: unknown[]; content?: unknown };
		if (Array.isArray(r.members)) return { ...(n as object), members: r.members.map(rewrite) };
		if (r.content && typeof r.content === 'object') return { ...(n as object), content: rewrite(r.content) };
		return n;
	};
	const relabeled = rewrite(content);
	wireRecordRenamedField([...names][0]!, newName);
	return relabeled;
}

function resolveFieldPlaceholder(
	patch: FieldPlaceholder,
	originalMember: RuntimeRule,
	enclosing?: readonly RuntimeRule[]
): RuntimeRule {
	let content: unknown = originalMember;
	let carried: RuleAnnotationsShape | undefined;
	if (isFieldLike(content)) {
		carried = withoutSourceKeys((content as { annotations?: RuleAnnotationsShape }).annotations);
		const overrideName = patch.name;
		const existingName = (content as { name?: string }).name ?? '(unknown)';
		const isEnrichShaped = isEnrichShapedFieldWrapper(content);
		if (overrideName !== existingName) wireRecordRenamedField(existingName, overrideName);
		if (overrideName === existingName && !process.env.SMTREE_QUIET) {
			const parentKind = wireGetCurrentRuleKind() ?? '(unknown)';
			const label = isEnrichShaped ? 'an enrich-labeled FIELD' : 'an existing FIELD';
			const advice = isEnrichShaped ? 'enrich will cover it automatically.' : 'it already has this name.';
			process.stderr.write(
				`transform: override field('${overrideName}') on '${parentKind}' wraps ${label} — ` +
					`duplicate name ('${overrideName}'). Drop the override entry; ${advice}\n`
			);
		}
		content = content.content;
	} else {
		const nested = findEnrichShapedFieldThroughTransparentWrappers(originalMember);
		if (nested !== null) {
			const overrideName = patch.name;
			if (nested.found.name !== overrideName) wireRecordRenamedField(nested.found.name, overrideName);
			const renamedField = {
				...nested.found,
				name: overrideName,
				annotations: { ...(nested.found as { annotations?: object }).annotations, fieldSource: 'override' }
			};
			const reconstructed = nested.reconstruct(renamedField) as RuntimeRule;
			return reconstructed;
		}
		const relabeled = relabelUniformFieldSet(content, patch.name);
		if (relabeled !== null) {
			return relabeled as RuntimeRule;
		}
		const unified = unifyChoiceArmFieldNames(content, patch.name);
		if (unified !== content) {
			content = unified;
		}
	}
	const maybeSymbolized = insideLexicalToken(enclosing) ? content : maybeKeywordSymbol(patch.name, content);
	if (maybeSymbolized !== content) {
		content = maybeSymbolized;
	}
	content = withoutAutomaticVariants(content);
	const native = (globalThis as { field?: (n: string, c: unknown) => unknown }).field;
	if (typeof native !== 'function') {
		throw new Error(
			'transform: no global field() found — patches that use the one-arg field() form require a runtime that injects field() (semmetree evaluate.ts or tree-sitter CLI)'
		);
	}
	const result = native(patch.name, content) as object;
	const renamed = withOwnAnnotations(result, { fieldSource: 'override' }) as unknown as RuntimeRule;
	return carried === undefined ? renamed : withAnnotations(renamed, carried);
}

function resolveAliasPlaceholder(
	patch: AliasPlaceholder,
	site: RuntimeRule,
	enclosing?: readonly RuntimeRule[]
): RuntimeRule {
	const originalMember = isEnrichShapedFieldWrapper(site) ? (site.content as RuntimeRule) : site;
	const labelled = (resolved: RuntimeRule): RuntimeRule => relabelledArm(resolved, originalMember, wireAutomaticVariants()) as RuntimeRule;
	const ruleName = '_' + patch.name;
	const lift = enrichLiftArmOf(originalMember);
	if (lift !== null) return labelled(renameEnrichLift(originalMember, lift, ruleName, patch.name));
	if (isSymbolType(originalMember.type)) return aliasInPlace(originalMember, patch.name);
	const mint = (body: RuntimeRule): RuntimeRule => registerAliasedVariant(ruleName, patch.name, body, (b) => wrapMintedBody(b, enclosing));
	if ((originalMember as { type?: string }).type === 'ALIAS') {
		const content = contentOf(originalMember);
		if (!isSymbolType(content.type)) return labelled(mint(content));
		const renamed = { ...originalMember, named: true, value: patch.name };
		return labelled(renamed);
	}
	return labelled(mint(originalMember));
}

export function registerAliasedVariant(
	ruleName: string,
	nodeName: string,
	originalMember: RuntimeRule,
	bodyWrapper: (body: RuntimeRule) => RuntimeRule
): RuntimeRule {
	const single = originalMember as { type?: string; name?: string };
	if (single.type === 'SYMBOL' && typeof single.name === 'string') {
		if (ruleName === nodeName && single.name.startsWith('_')) {
			wireRegisterMintedRule(ruleName, nodeName, withHoistedAnnotation(originalMember));
			return symbolRef(nodeName);
		}
		const alias = nativeRuleFn<(content: unknown, value: unknown) => RuntimeRule>('alias');
		return alias(originalMember, symbolRef(nodeName));
	}
	const wasEmpty = matchesEmpty(originalMember);
	const factored = factorOutEmptiness(originalMember);
	if (wasEmpty && !factored) {
		throw new Error(
			`variant()/alias(): can't extract '${ruleName}' — its content matches the empty string and no non-empty core could be factored out. ` +
				`Tree-sitter rejects syntactic rules that match empty. Restructure the parent rule (e.g. lift the empty case outside the choice) before splitting.`
		);
	}
	const carved = factored ? withEmptyChoices(factored.nonEmpty, factored.erased) : originalMember;
	const symbols = wireSymbols();
	const body = symbols === undefined ? carved : flattenedListBody(carved, symbols);
	wireRegisterMintedRule(ruleName, nodeName, bodyWrapper(hoistedUnlessToken(body as RuntimeRule)));
	const aliasNode = ruleRef(ruleName, nodeName);
	if (factored) {
		const optional = (globalThis as { optional?: (c: unknown) => unknown }).optional;
		if (typeof optional !== 'function') {
			throw new Error(
				'transform: no global optional() found — variant()/alias() on empty-matching content needs runtime optional()'
			);
		}
		return optional(aliasNode) as RuntimeRule;
	}
	return aliasNode;
}

function hoistedUnlessToken(body: RuntimeRule): RuntimeRule {
	return lexesAsOneToken(body) ? body : withHoistedAnnotation(body);
}

function factorOutEmptiness(rule: RuntimeRule): { nonEmpty: unknown; erased: readonly string[] } | null {
	if (!matchesEmpty(rule)) return null;
	return extractNonEmpty(rule);
}

function extractNonEmpty(rule: RuntimeRule): { nonEmpty: unknown; erased: readonly string[] } | null {
	const t = rule.type;
	if (isPlainRepeatType(t)) {
		const r = rule as unknown as Record<string, unknown>;
		const nonEmpty: Record<string, unknown> = {
			...r,
			type: 'REPEAT1'
		};
		return { nonEmpty, erased: [] };
	}
	const own = emptyChoicesAt(rule);
	const optional = optionalContentOf(rule);
	if (optional !== undefined) {
		const dropped = [...own, ...droppedEmptyChoices(rule).flatMap((i) => emptyChoicesWithin(membersOf(rule)[i]))];
		if (!matchesEmpty(optional)) return { nonEmpty: optional, erased: dropped };
		const inner = extractNonEmpty(optional);
		return inner === null ? null : { nonEmpty: inner.nonEmpty, erased: [...dropped, ...inner.erased] };
	}
	if (isChoiceType(t)) {
		const members = membersOf(rule);
		const nonEmpty = members.filter((m) => !matchesEmpty(m));
		if (nonEmpty.length === 0) return null;
		const erased = [...own, ...members.flatMap((m) => (matchesEmpty(m) ? emptyChoicesWithin(m) : []))];
		if (nonEmpty.length === 1) return { nonEmpty: nonEmpty[0], erased };
		return { nonEmpty: { type: t, members: nonEmpty }, erased };
	}
	if (isSeqType(t)) {
		const members = [...membersOf(rule)];
		for (let i = 0; i < members.length; i++) {
			const factored = extractNonEmpty(members[i]!);
			if (factored) {
				members[i] = factored.nonEmpty as RuntimeRule;
				return { nonEmpty: { type: t, members }, erased: [...own, ...factored.erased] };
			}
		}
		return null;
	}
	return null;
}
