import { isChoiceType, isFieldType, isPrecLike, isPrecWrapper, patternAcceptsEmpty, realizesEmpty, isRepeatType, isSeqType, isStringType, isSymbolType, isTokenWrapperType, typeEq, type EmptinessCtx, type Peeled, type PrecWrapperLike, type PrecWrappersOf } from '../types/runtime-shapes.ts';
import { type RuntimeRule } from '@semmetree/model/runtime-shapes';
import { escapeRegexLiteral, matchesWordShape, ruleToRegexSource, wordCharClass } from '../util/word-matcher.ts';
import { compileAnchoredPattern } from '../types/runtime-shapes.ts';
import { patternLiteral } from '../util/pattern-pieces.ts';
import { unboundedLoop } from '../util/pattern-loop.ts';
import {
	ALIAS,
	CHOICE,
	DEDENT,
	EOF,
	FIELD,
	IMMEDIATE_TOKEN,
	INDENT,
	NEWLINE,
	OPTIONAL,
	PATTERN,
	REPEAT,
	REPEAT1,
	SEQ,
	STRING,
	SUPERTYPE,
	SYMBOL,
	TOKEN,
} from '@semmetree/model/rule-types'; // @rule-type-consts
import type { AnyRule, ChoiceRule, PatternRule, PhaseName, RenderRule, Rule, SeqRule, StringRule } from '@semmetree/model/rule';
import type {
	PatternRule as GrammarPatternRule,
	StringRule as GrammarStringRule,
	SymbolRule as GrammarSymbolRule
} from '@semmetree/model/grammar-json';
import { assertNever } from '../polymorph-variant.ts';
import { RuleWalker } from './rule-walker.ts';

export function normalizeEnumMembers(members: readonly StringRule[]): StringRule | ChoiceRule {
	if (members.length === 1) return members[0]!;
	return { type: CHOICE, members: members as StringRule[] } satisfies ChoiceRule;
}

export function classifyByType(
	ruleType: Rule<'evaluate'>['type'],
	anyChildNonterminal: boolean
): 'terminal' | 'nonterminal' {
	switch (ruleType) {
		case SYMBOL:
		case SUPERTYPE:
		case PATTERN:
			return 'nonterminal';
		case CHOICE:
		case REPEAT:
		case REPEAT1:
			return 'nonterminal';
		case STRING:
		case INDENT:
		case DEDENT:
		case NEWLINE:
		case EOF:
		case 'BLANK':
			return 'terminal';
		case TOKEN:
		case FIELD:
		case ALIAS:
		case SEQ:
		case OPTIONAL:
		case 'PREC':
		case 'PREC_LEFT':
		case 'PREC_RIGHT':
		case 'PREC_DYNAMIC':
		case 'RESERVED':
		case IMMEDIATE_TOKEN:
			return anyChildNonterminal ? 'nonterminal' : 'terminal';
		default:
			return assertNever(ruleType);
	}
}

export function isNonterminalRuleType<Phase extends PhaseName>(rule: Rule<Phase>): boolean {
	if (isBlank(rule)) return false;
	const anyChildNonterminal = ruleChildren(rule).some((child) => isNonterminalRuleType(child));
	return classifyByType(rule.type, anyChildNonterminal) === 'nonterminal';
}

export function ruleChildren<Phase extends PhaseName>(rule: Rule<Phase>): readonly Rule<Phase>[] {
	const anyRule = rule as AnyRule;
	switch (anyRule.type) {
		case TOKEN:
		case FIELD:
		case ALIAS:
		case OPTIONAL:
		case 'PREC':
		case 'PREC_LEFT':
		case 'PREC_RIGHT':
		case 'PREC_DYNAMIC':
		case 'RESERVED':
		case IMMEDIATE_TOKEN:
			return [anyRule.content as Rule<Phase>];
		case SEQ:
			return anyRule.members as Rule<Phase>[];
		case CHOICE:
		case REPEAT:
		case REPEAT1:
			return (anyRule.type === CHOICE ? anyRule.members : [anyRule.content]) as Rule<Phase>[];
		case SYMBOL:
		case SUPERTYPE:
		case PATTERN:
		case STRING:
		case INDENT:
		case DEDENT:
		case NEWLINE:
		case EOF:
		case 'BLANK':
			return [];
		default:
			return assertNever(anyRule);
	}
}

export function isEnumChoiceRule<P extends PhaseName>(
	rule: Rule<P>
): rule is ChoiceRule<P> & { readonly __enumShaped?: never } {
	return (
		rule.type === CHOICE &&
		rule.members.length >= 2 &&
		rule.members.every((m) => m.type === STRING || (m.type === SYMBOL && m.literal !== undefined))
	);
}

export function isSpliceableBareMember(rule: Rule<'normalize'>): rule is SeqRule<'normalize'> | ChoiceRule<'normalize'> {
	return (
		(rule.type === SEQ || isBlank(rule)) &&
		rule.fieldName === undefined &&
		rule.separator === undefined &&
		rule.multiplicity === undefined
	);
}
import type { DelimiterMode } from '@semmetree/model/rule';
import { isRepeatedMultiplicity } from '@semmetree/model/multiplicity';
import { type GrammarRecord, isParserHiddenName, isRecord } from '@semmetree/model/rule-patterns';

interface SeparatorFact {
	readonly value: RuntimeRule;
	readonly trailing?: DelimiterMode;
	readonly leading?: DelimiterMode;
	readonly terminated?: true;
	readonly finalKinds?: readonly string[];
	readonly singleElementNeedsLeading?: true;
	readonly singleElementNoTrailingKinds?: readonly string[];
	readonly lastElementNoTrailingKinds?: readonly string[];
}

function sameKinds(a: readonly string[] = [], b: readonly string[] = []): boolean {
	return a.length === b.length && a.every((kind, i) => kind === b[i]);
}

export function separatorFactsEqual(a: SeparatorFact | undefined, b: SeparatorFact | undefined): boolean {
	if (a === undefined || b === undefined) return a === b;
	return (
		a.trailing === b.trailing &&
		a.leading === b.leading &&
		a.terminated === b.terminated &&
		a.singleElementNeedsLeading === b.singleElementNeedsLeading &&
		sameKinds(a.finalKinds, b.finalKinds) &&
		sameKinds(a.singleElementNoTrailingKinds, b.singleElementNoTrailingKinds) &&
		sameKinds(a.lastElementNoTrailingKinds, b.lastElementNoTrailingKinds) &&
		rulesEqual(a.value, b.value)
	);
}

type RuleLike = { readonly type: string };

export function isBlank(rule: unknown): boolean {
	if (!rule || typeof rule !== 'object') return false;
	const r = rule as { type?: unknown; members?: unknown };
	if (r.type === 'BLANK') return true;
	return (r.type === CHOICE || r.type === SEQ) && Array.isArray(r.members) && r.members.length === 0;
}

export function isEmptyChoice(rule: unknown): boolean {
	if (!rule || typeof rule !== 'object') return false;
	const r = rule as { type?: unknown; members?: unknown };
	return r.type === CHOICE && Array.isArray(r.members) && r.members.length === 0;
}

export const isBlankArm = (rule: unknown): boolean => isBlank(rule) && !isEmptyChoice(rule);

export function withoutBlankMembers<R extends RuleLike & { readonly members: readonly unknown[] }>(seq: R, blank: (rule: unknown) => boolean = isBlank): R {
	return seq.members.some(blank) ? { ...seq, members: seq.members.filter((member) => !blank(member)) } : seq;
}

type RuntimeNode = RuntimeRule & { readonly members?: readonly RuntimeNode[]; readonly content?: RuntimeNode };

interface SplicedPosition {
	readonly written: readonly RuntimeNode[];
	readonly shape: RuntimeNode;
	readonly members?: readonly SplicedPosition[];
	readonly content?: SplicedPosition;
}

function splicedOf(rule: RuntimeNode): SplicedPosition {
	const content = rule.content === undefined ? {} : { content: splicedOf(rule.content) };
	if (rule.members === undefined || !isSeqType(rule.type)) return { written: [rule], shape: rule, ...(rule.members === undefined ? {} : { members: rule.members.map(splicedOf) }), ...content };
	const absorbed: RuntimeNode[] = [];
	const members = rule.members.map(splicedOf).flatMap((member) => {
		if (!isSeqType(member.shape.type) && !isBlankArm(member.shape)) return [member];
		absorbed.push(...member.written);
		return member.members ?? [];
	});
	if (members.length === 1) return { ...members[0]!, written: [rule, ...absorbed, ...members[0]!.written] };
	return { written: [rule, ...absorbed], shape: rule, members };
}

function shapedOf(position: SplicedPosition): RuntimeNode {
	return {
		...position.shape,
		...(position.members === undefined ? {} : { members: position.members.map(shapedOf) }),
		...(position.content === undefined ? {} : { content: shapedOf(position.content) })
	};
}

export function withBareSequencesSpliced(rule: RuntimeNode): RuntimeNode {
	return shapedOf(splicedOf(rule));
}

function everyWrittenAt(position: SplicedPosition): RuntimeNode[] {
	return [...position.written, ...(position.members ?? []).flatMap(everyWrittenAt), ...(position.content === undefined ? [] : everyWrittenAt(position.content))];
}

export function splicedCounterparts(rule: RuntimeNode, other: RuntimeNode): (readonly [RuntimeNode, readonly RuntimeNode[]])[] {
	const pairs: (readonly [RuntimeNode, readonly RuntimeNode[]])[] = [];
	const visit = (at: SplicedPosition, counterpart: SplicedPosition, holder: RuntimeNode): void => {
		const target = isEmptyChoice(at.written[0]) ? holder : at.written[0]!;
		const aligned = at.members?.length === counterpart.members?.length;
		const children = [
			...(counterpart.content === undefined ? [] : [{ twin: at.content, child: counterpart.content }]),
			...(counterpart.members ?? []).map((child, i) => ({ twin: aligned ? at.members?.[i] : undefined, child }))
		].map(({ twin, child }) => ({ child, twin: twin !== undefined && rulesEqual(shapedOf(twin), shapedOf(child)) ? twin : undefined }));
		pairs.push([target, [...counterpart.written, ...children.flatMap(({ twin, child }) => (twin === undefined ? everyWrittenAt(child) : []))]]);
		for (const { twin, child } of children) if (twin !== undefined) visit(twin, child, target);
	};
	const root = splicedOf(rule);
	visit(root, splicedOf(other), root.written[0]!);
	return pairs;
}

export function optionalContentOf<R extends RuleLike>(rule: R, blank: (rule: unknown) => boolean = isBlank): R | undefined {
	if (rule.type === OPTIONAL) return (rule as unknown as { content: R }).content;
	if (rule.type !== CHOICE) return undefined;
	const choice = rule as unknown as RuleLike & { readonly members?: readonly R[] };
	if (!Array.isArray(choice.members)) return undefined;
	const blanked = withoutBlankMembers(choice as RuleLike & { readonly members: readonly R[] }, blank).members;
	if (blanked === choice.members) return undefined;
	const arms = blanked.length > 0 ? blanked : withoutLastBlank(choice.members);
	if (arms.length === 0) return undefined;
	return arms.length === 1 ? arms[0] : ({ type: CHOICE, members: arms } as unknown as R);
}

export function droppedEmptyChoices(rule: RuleLike): readonly number[] {
	const members = (rule as { readonly members?: readonly unknown[] }).members;
	if (rule.type !== CHOICE || !Array.isArray(members) || !members.some((member) => !isBlank(member))) return [];
	return members.flatMap((member, i) => (isEmptyChoice(member) ? [i] : []));
}

function withoutLastBlank<R extends RuleLike>(members: readonly R[]): readonly R[] {
	const at = members.map((member) => member.type).lastIndexOf('BLANK');
	return at < 0 ? [] : [...members.slice(0, at), ...members.slice(at + 1)];
}

export function isArmChoice(rule: RuleLike): boolean {
	return rule.type === CHOICE && optionalContentOf(rule) === undefined;
}

export function isImmediateToken(rule: RuleLike): boolean {
	return rule.type === IMMEDIATE_TOKEN || (rule.type === TOKEN && (rule as { immediate?: unknown }).immediate === true);
}

type CanonicalForm = string | number | boolean | null | readonly CanonicalForm[];

export function ruleKey(rule: RuntimeRule): string {
	return JSON.stringify(canonicalRuleForm(rule));
}

function canonicalRuleForm(rule: unknown): CanonicalForm {
	if (typeof rule !== 'object' || rule === null) return rule as CanonicalForm;
	const r = rule as Record<string, unknown> & RuleLike;
	const separator = 'separator' in r ? canonicalSeparatorForm(r.separator) : null;
	if (isBlankArm(r)) return ['BLANK', null, null, null, separator, null];
	const optional = optionalContentOf(r, isBlankArm);
	if (optional !== undefined) return [OPTIONAL, null, null, null, separator, [canonicalRuleForm(optional)]];
	const type = isImmediateToken(r) ? IMMEDIATE_TOKEN : ((r.type as string | undefined) ?? null);
	const name = typeof r.name === 'string' ? r.name : typeof r.context_name === 'string' ? r.context_name : null;
	const plain = typeof r.value === 'string' || typeof r.value === 'number' ? r.value : null;
	const value = typeof r.flags === 'string' && r.flags !== '' ? [plain, r.flags] : plain;
	const named = typeof r.named === 'boolean' ? r.named : null;

	const members = r.members as readonly unknown[] | undefined;
	if (members !== undefined) return [type, name, value, named, separator, members.map(canonicalRuleForm)];

	const content = r.content;
	if (content !== undefined) return [type, name, value, named, separator, [canonicalRuleForm(content)]];

	return [type, name, value, named, separator, null];
}

function canonicalSeparatorForm(separator: unknown): CanonicalForm {
	if (typeof separator !== 'object' || separator === null) return separator as CanonicalForm;
	const sep = separator as { readonly value?: unknown; readonly trailing?: unknown; readonly leading?: unknown };
	return [
		'fact',
		typeof sep.trailing === 'string' ? sep.trailing : null,
		typeof sep.leading === 'string' ? sep.leading : null,
		canonicalRuleForm(sep.value)
	];
}

export function rulesEqual(a: RuntimeRule, b: RuntimeRule): boolean {
	return ruleKey(a) === ruleKey(b);
}

export function leadingLiteralOf(r: RuntimeRule): string | null {
	if (!typeEq(r.type, 'CHOICE')) return null;
	const members = ((r as { members?: RuntimeRule[] }).members ?? []) as RuntimeRule[];
	const lit = members.find((m) => typeEq(m.type, 'STRING'));
	return lit ? ((lit as { value?: unknown }).value as string) : null;
}

export function separatorOf<R extends RuntimeRule>(
	resolved: R,
	symbols: SymbolSource
): { content: R; separator: R; trailing?: boolean } | null {
	if (!typeEq(resolved.type, 'SEQ')) return null;
	const members = (resolved as { members?: R[] }).members;
	if (!members || members.length !== 2) return null;
	const [first, second] = members as [R, R];

	const firstIsStr = typeEq(first.type, 'STRING');
	const secondIsStr = typeEq(second.type, 'STRING');

	if (firstIsStr && !secondIsStr) return { content: second, separator: first };
	if (secondIsStr && !firstIsStr) return { content: first, separator: second, trailing: true };

	const isToken = (r: RuntimeRule): boolean => isArmChoice(r) && terminalContentOf(r as AnyRule, symbols.isTerminal);
	if (isToken(first) && !secondIsStr) return { content: second, separator: first };
	if (isToken(second) && !firstIsStr) return { content: first, separator: second, trailing: true };

	return null;
}

const ruleEmptiness: EmptinessCtx<unknown> = {
	settled(rule) {
		if (!rule || typeof rule !== 'object') return false;
		const r = rule as Record<string, unknown>;
		const t = r.type;
		if (isBlank(r) || t === OPTIONAL || t === REPEAT) return true;
		if (t === STRING) return r.value === '';
		if (t === PATTERN) return patternAcceptsEmpty(String(r.value));
		if (t === SEQ || t === CHOICE || t === REPEAT1 || t === FIELD || isPrecWrapper(r as RuleLike)) return undefined;
		return false;
	},
	children(rule) {
		const r = rule as Record<string, unknown>;
		if (r.type === SEQ || r.type === CHOICE) return Array.isArray(r.members) ? (r.members as readonly unknown[]) : [];
		return [r.content];
	},
	isChoice: (rule) => (rule as { type?: unknown }).type === CHOICE
};

export function matchesEmpty(rule: unknown): boolean {
	return realizesEmpty(rule, ruleEmptiness);
}

function collectSlots(members: unknown[], rulesBag?: Record<string, unknown>): unknown[] {
	const slots: unknown[] = [];
	for (const m of members) {
		if (!m || typeof m !== 'object') continue;
		const r = m as Record<string, unknown>;
		const t = typeof r.type === 'string' ? r.type : '';

		if (isStringType(t) || typeEq(t, 'TOKEN') || typeEq(t, EOF) || isBlank(r)) continue;

		if (rulesBag && isSymbolType(t)) {
			const name = typeof r.name === 'string' ? r.name : undefined;
			if (name !== undefined && !(name in rulesBag)) continue;
		}

		slots.push(m);
	}
	return slots;
}

export function isMultiSlotRepeatElement(content: unknown, symbols: SymbolSource): boolean {
	const core = unwrapPrec(content) as RuntimeRule | undefined;
	if (!core || typeof core !== 'object' || !isSeqType(core.type)) return false;
	if (separatorOf(core, symbols) !== null || !('members' in core) || !Array.isArray(core.members)) return false;
	return collectSlots(core.members, symbols.rules).length >= 2;
}

export function peelPrecs<R>(rule: R): { precs: PrecWrappersOf<R>; core: Peeled<R> };
export function peelPrecs(rule: unknown): { precs: PrecWrapperLike[]; core: unknown } {
	const precs: PrecWrapperLike[] = [];
	let core = rule;
	while (isPrecLike(core)) {
		precs.push(core);
		core = core.content;
	}
	return { precs, core };
}

export function mintedBodyPrecs<R extends { readonly type: string }>(content: R, ambientPrecs: readonly R[]): readonly R[] {
	const merging: ReadonlySet<string> = new Set(['PREC', 'PREC_LEFT', 'PREC_RIGHT', 'PREC_DYNAMIC', 'FIELD', 'ALIAS']);
	const associative: ReadonlySet<string> = new Set(['PREC_LEFT', 'PREC_RIGHT']);
	const isStatic = (wrapper: R): boolean => wrapper.type === 'PREC' || associative.has(wrapper.type);
	const isAssociative = (wrapper: R): boolean => associative.has(wrapper.type);
	const contentOf = (rule: R): R | undefined => (rule as { readonly content?: R }).content;
	const mergesInto = (outer: R, inner: R): boolean => {
		let node = contentOf(outer);
		while (node !== undefined && node !== inner && merging.has(node.type)) node = contentOf(node);
		return node === inner;
	};
	const effective = (wrappers: readonly R[]): { readonly numbered?: R; readonly associated?: R } => {
		const groups: R[][] = [];
		for (const [at, wrapper] of wrappers.entries()) {
			if (at > 0 && mergesInto(wrappers[at - 1]!, wrapper)) groups[groups.length - 1]!.push(wrapper);
			else groups.push([wrapper]);
		}
		return { numbered: groups.at(-1)?.[0], associated: groups.findLast((group) => group.some(isAssociative))?.find(isAssociative) };
	};
	const leading: R[] = [];
	for (let node: R | undefined = content; node !== undefined && merging.has(node.type); node = contentOf(node)) if (isStatic(node)) leading.push(node);
	const { numbered, associated } = effective([...ambientPrecs.filter(isStatic), ...leading]);
	const own = effective(leading);
	const valueOf = (wrapper: R | undefined): unknown => (wrapper as { readonly value?: unknown } | undefined)?.value;
	const reserved = ambientPrecs.findLast((wrapper) => wrapper.type === 'RESERVED');
	const wrapped = numbered !== undefined && (valueOf(own.numbered) !== valueOf(numbered) || own.associated?.type !== associated?.type);
	return [...(reserved === undefined ? [] : [reserved]), ...(wrapped ? [{ ...numbered, type: (associated ?? numbered).type } as R] : [])];
}

export function unwrapPrec<R>(rule: R): Peeled<R>;
export function unwrapPrec(rule: unknown): unknown {
	return peelPrecs(rule).core;
}

export function optionalReferenceOf<R extends RuleLike>(rule: R): R | undefined {
	let node = optionalContentOf(rule);
	while (node !== undefined) {
		const core = unwrapPrec(node) as R;
		if (isSymbolType(core.type)) return core;
		if (!isFieldType(core.type)) return undefined;
		node = (core as unknown as { content?: R }).content;
	}
	return undefined;
}

export function unwrapPrecAndOptional(rule: AnyRule): AnyRule {
	let node = unwrapPrec(rule);
	for (;;) {
		const optional = optionalContentOf(node);
		if (optional === undefined) return node;
		node = unwrapPrec(optional);
	}
}

function isRepeatLike(t: string): boolean {
	return isRepeatType(t) || typeEq(t, 'REPEAT1');
}

function flattenSeqMembers(members: unknown[]): unknown[] {
	const out: unknown[] = [];
	for (const m of members) {
		const core = unwrapPrec(m);
		if (core && typeof core === 'object') {
			const ct = (core as Record<string, unknown>).type;
			const inner = (core as Record<string, unknown>).members;
			if (typeof ct === 'string' && isSeqType(ct) && Array.isArray(inner)) {
				out.push(...flattenSeqMembers(inner));
				continue;
			}
		}
		out.push(m);
	}
	return out;
}

export function isEnrichedField(rule: unknown): boolean {
	const r = rule as { type?: unknown; annotations?: { fieldSource?: string } } | null | undefined;
	return typeof r?.type === 'string' && isFieldType(r.type) && r.annotations?.fieldSource === 'enriched';
}

export function throughEnrichedField(rule: unknown): unknown {
	return isEnrichedField(rule) ? (rule as { content?: unknown }).content : rule;
}

function seqHasTopLevelRepeat(members: unknown[]): boolean {
	for (const m of flattenSeqMembers(members)) {
		const core = unwrapPrec(throughEnrichedField(unwrapPrec(m)));
		if (!core || typeof core !== 'object') continue;
		const ct = (core as Record<string, unknown>).type;
		if (typeof ct === 'string' && isRepeatLike(ct)) return true;
	}
	return false;
}

function isNonterminalSeparatorType(t: string): boolean {
	return isChoiceType(t) || isSymbolType(t) || typeEq(t, 'PATTERN');
}

function repeatHasNonterminalSeparator(repeatRule: RuntimeRule, symbols: SymbolSource): boolean {
	const content = (repeatRule as { content?: unknown }).content;
	if (!content || typeof content !== 'object') return false;
	const detected = separatorOf(content as RuntimeRule, symbols);
	if (!detected) return false;
	return isNonterminalSeparatorType(detected.separator.type);
}

function isOptionalSeparatorFlank(member: unknown, sepValue: string): boolean {
	if (!member || typeof member !== 'object') return false;
	const content = optionalContentOf(member as RuleLike) as Record<string, unknown> | undefined;
	return content !== undefined && isStringType(content.type) && content.value === sepValue;
}

function repeatMemberHasGenuineSeparatorVariability(repeatRule: RuntimeRule, siblings: unknown[], symbols: SymbolSource): boolean {
	if (repeatHasNonterminalSeparator(repeatRule, symbols)) return true;

	const content = (repeatRule as { content?: unknown }).content;
	if (!content || typeof content !== 'object') return false;
	const detected = separatorOf(content as RuntimeRule, symbols);
	if (!detected || !isStringType(detected.separator.type)) return false;
	const sepValue = (detected.separator as unknown as { value?: unknown }).value;
	if (typeof sepValue !== 'string') return false;

	return siblings.some((m) => m !== repeatRule && isOptionalSeparatorFlank(m, sepValue));
}

function repeatHasGenuineSeparatorVariability(repeatRule: RuntimeRule, symbols: SymbolSource): boolean {
	return repeatHasNonterminalSeparator(repeatRule, symbols);
}

function seqHasGenuineSeparatorVariability(members: unknown[], symbols: SymbolSource): boolean {
	const flat = flattenSeqMembers(members);
	const repeatMembers: RuntimeRule[] = [];
	for (const m of flat) {
		const core = unwrapPrec(throughEnrichedField(unwrapPrec(m)));
		if (!core || typeof core !== 'object') continue;
		const ct = (core as Record<string, unknown>).type;
		if (typeof ct !== 'string' || !isRepeatLike(ct)) continue;
		const content = (core as { content?: unknown }).content;
		if (content && typeof content === 'object' && separatorOf(content as RuntimeRule, symbols) !== null) {
			repeatMembers.push(core as RuntimeRule);
		}
	}
	if (repeatMembers.length !== 1) return false;
	return repeatMemberHasGenuineSeparatorVariability(repeatMembers[0]!, flat, symbols);
}

export function isInlineSafe(seqBody: unknown, symbols: SymbolSource): boolean {
	if (!seqBody || typeof seqBody !== 'object') return false;
	const r = seqBody as Record<string, unknown>;
	const t = typeof r.type === 'string' ? r.type : '';

	if (isRepeatLike(t)) return !repeatHasGenuineSeparatorVariability(seqBody as RuntimeRule, symbols);

	if (typeEq(t, 'ALIAS')) return true;

	if (!isSeqType(t)) return false;

	const members = r.members;
	if (!Array.isArray(members)) return false;

	if (choicesAreListPositions(separatedListBodyInfo(seqBody as Rule, symbols))) return false;
	if (seqHasTopLevelRepeat(members)) return !seqHasGenuineSeparatorVariability(members, symbols);

	const slots = collectSlots(members, symbols.rules);

	if (slots.length !== 1) return false;

	const core = unwrapPrec(slots[0]);
	if (!core || typeof core !== 'object') return false;
	const coreType = (core as Record<string, unknown>).type;
	if (typeof coreType !== 'string') return false;

	return isFieldType(coreType) || isSymbolType(coreType);
}

type ChoiceShape = { readonly type?: unknown; readonly named?: unknown; readonly value?: unknown; readonly name?: unknown; readonly literal?: unknown; readonly content?: ChoiceShape; readonly members?: readonly ChoiceShape[] };

function typeOf(rule: ChoiceShape | undefined): string | undefined {
	return typeof rule?.type === 'string' ? rule.type : undefined;
}

function isNamedAlias(rule: ChoiceShape): boolean {
	return typeEq(typeOf(rule) ?? '', 'ALIAS') && rule.named === true;
}

export function isNamedArmChoice(body: unknown): boolean {
	const b = body as ChoiceShape | undefined;
	if (!isChoiceType(typeOf(b) ?? '') || !Array.isArray(b!.members) || b!.members.length === 0) return false;
	return b!.members.every((m) => isNamedAlias(m) && isSymbolType(typeOf(m.content) ?? ''));
}

export type HiddenChoiceClass = 'enum' | 'named-arms' | 'supertype';

function isEnumMember(member: ChoiceShape, storageBodyOf: (name: string) => unknown): boolean {
	const t = typeOf(member) ?? '';
	if (isStringType(t)) return true;
	if (isSymbolType(t)) return member.literal !== undefined;
	if (!isNamedAlias(member)) return false;
	const content = member.content;
	if (isStringType(typeOf(content) ?? '')) return true;
	return isSymbolType(typeOf(content) ?? '') && typeof content!.name === 'string' && isStringType(typeOf(storageBodyOf(content!.name) as ChoiceShape) ?? '');
}

function aliasesSymbol(content: ChoiceShape | undefined): boolean {
	const t = typeOf(content) ?? '';
	if (isSymbolType(t)) return true;
	return typeEq(t, 'TOKEN') && aliasesSymbol(content!.content);
}

function isSupertypeMember(member: ChoiceShape): boolean {
	const t = typeOf(member) ?? '';
	if (isSymbolType(t) || isStringType(t)) return true;
	return isNamedAlias(member) && (isStringType(typeOf(member.content) ?? '') || aliasesSymbol(member.content));
}

function flattenChoiceMembers(members: readonly ChoiceShape[]): ChoiceShape[] {
	return members.flatMap((member) => {
		const m = unwrapPrec(member) as ChoiceShape;
		return isChoiceType(typeOf(m) ?? '') ? flattenChoiceMembers(m.members ?? []) : [m];
	});
}

export function hiddenChoiceClass(body: unknown, storageBodyOf: (name: string) => unknown, namedArms: boolean): HiddenChoiceClass | undefined {
	const b = body as ChoiceShape | undefined;
	if (!isChoiceType(typeOf(b) ?? '') || !Array.isArray(b!.members)) return undefined;
	if (b!.members.every((m) => isEnumMember(m, storageBodyOf))) return 'enum';
	if (namedArms) return 'named-arms';
	return flattenChoiceMembers(b!.members).every(isSupertypeMember) ? 'supertype' : undefined;
}

export function throughPrec<T>(rule: T, fn: (core: T) => T): T {
	const r = rule as { type?: unknown; content?: T };
	if (typeof r?.type !== 'string' || !isPrecWrapper(r as { type: string }) || r.content === undefined) return fn(rule);
	const content = throughPrec(r.content, fn);
	return content === r.content ? rule : ({ ...(rule as object), content } as T);
}

export function isSupertypeLike(body: unknown): boolean {
	const b = unwrapPrec(body);
	if (!b || typeof b !== 'object') return false;
	const t = (b as Record<string, unknown>).type;
	if (typeof t !== 'string' || !isChoiceType(t)) return false;
	const members = (b as Record<string, unknown>).members;
	if (!Array.isArray(members) || members.length === 0) return false;
	return members.every((m) => {
		const core = unwrapPrec(m);
		if (!core || typeof core !== 'object') return false;
		const c = core as Record<string, unknown>;
		const coreType = c.type;
		if (typeof coreType !== 'string') return false;
		if (isSymbolType(coreType) || isStringType(coreType)) return true;
		if (typeEq(coreType, 'ALIAS')) return c.named === true;
		if (!isChoiceType(coreType)) return false;
		const arms = c.members;
		return Array.isArray(arms) && arms.length > 0 && arms.every((arm) => {
			const armCore = unwrapPrec(arm) as Record<string, unknown> | null;
			return typeof armCore?.type === 'string' && typeEq(armCore.type, 'ALIAS') && armCore.named === true;
		});
	});
}

export function mintAddsNodeLevel(body: unknown, declaredSupertype: boolean): boolean {
	return declaredSupertype || isSupertypeLike(body);
}

export function isKindChoice(body: unknown): boolean {
	const b = unwrapPrec(body);
	if (!b || typeof b !== 'object') return false;
	const t = (b as Record<string, unknown>).type;
	if (typeof t !== 'string' || !isChoiceType(t)) return false;
	const members = (b as Record<string, unknown>).members;
	if (!Array.isArray(members) || members.length === 0) return false;
	return members.every((m) => {
		const core = unwrapPrec(m);
		if (!core || typeof core !== 'object') return false;
		const c = core as Record<string, unknown>;
		const coreType = c.type;
		if (typeof coreType !== 'string') return false;
		if (isSymbolType(coreType)) return true;
		return (typeEq(coreType, 'ALIAS') && c.named === true) || isKindChoice(core);
	});
}

export function isPermutationChoice(
	body: unknown,
	rulesBag?: Record<string, unknown>,
	kwRules?: Record<string, unknown>,
	wordMatcher?: RegExp
): boolean {
	const b = unwrapPrec(body);
	if (!b || typeof b !== 'object') return false;
	const t = (b as Record<string, unknown>).type;
	if (typeof t !== 'string' || !isChoiceType(t)) return false;
	const members = (b as Record<string, unknown>).members;
	if (!Array.isArray(members)) return false;
	const arms = members.filter(
		(m) => m && typeof m === 'object' && !isBlank(m)
	);
	if (arms.length < 2) return false;
	const keySets: Set<string>[] = [];
	for (const arm of arms) {
		const keys = permutationArmSlotKeys(arm, rulesBag, kwRules, wordMatcher);
		if (keys === null) return false;
		keySets.push(keys);
	}
	const first = keySets[0]!;
	if (!keySets.every((s) => s.size === first.size && [...s].every((k) => first.has(k)))) return false;
	return new Set(arms.map((a) => JSON.stringify(a))).size >= 2;
}

function permutationArmSlotKeys(
	arm: unknown,
	rulesBag?: Record<string, unknown>,
	kwRules?: Record<string, unknown>,
	wordMatcher?: RegExp
): Set<string> | null {
	const core = unwrapPrec(arm);
	if (!core || typeof core !== 'object') return null;
	const t = (core as Record<string, unknown>).type;
	if (typeof t !== 'string' || !isSeqType(t)) return null;
	const members = (core as Record<string, unknown>).members;
	if (!Array.isArray(members) || members.length < 2) return null;
	const keys = new Set<string>();
	for (const member of members) {
		const key = permutationAtomKey(member, rulesBag, kwRules, wordMatcher);
		if (key === null || keys.has(key)) return null;
		keys.add(key);
	}
	return keys;
}

function permutationAtomKey(
	member: unknown,
	rulesBag?: Record<string, unknown>,
	kwRules?: Record<string, unknown>,
	wordMatcher?: RegExp
): string | null {
	let core: unknown = unwrapPrec(member);
	let fieldName: string | undefined;
	for (;;) {
		if (!core || typeof core !== 'object') return null;
		const r = core as Record<string, unknown>;
		const t = typeof r.type === 'string' ? r.type : '';
		if (isFieldType(t)) {
			if (fieldName === undefined && typeof r.name === 'string') fieldName = r.name;
			core = unwrapPrec(r.content);
			continue;
		}
		const optional = optionalContentOf(r as RuleLike);
		if (optional !== undefined) {
			core = unwrapPrec(optional);
			continue;
		}
		if (isChoiceType(t)) return null;
		break;
	}
	const r = core as Record<string, unknown>;
	const t = typeof r.type === 'string' ? r.type : '';
	const keyed = (lit: string | null, fallback: string): string => {
		if (lit !== null && (fieldName === undefined || fieldName === lit)) return `lit:${lit}`;
		const bare = lit !== null ? `lit:${lit}` : fallback;
		return fieldName === undefined ? bare : `field:${fieldName}=${bare}`;
	};
	if (isStringType(t)) {
		const v = r.value;
		if (typeof v !== 'string' || !matchesWordShape(v, wordMatcher)) return null;
		return keyed(v, '');
	}
	if (isSymbolType(t)) {
		const name = typeof r.name === 'string' ? r.name : undefined;
		if (name === undefined) return null;
		return keyed(symbolLiteralOf(name, rulesBag, kwRules), `sym:${name}`);
	}
	return null;
}

function symbolLiteralOf(name: string, rules?: Readonly<Record<string, unknown>>, kwRules?: Readonly<Record<string, unknown>>): string | null {
	return resolveRuleLiteral(kwRules?.[name] ?? rules?.[name]);
}

function resolveRuleLiteral(body: unknown): string | null {
	const core = unwrapPrec(body);
	if (!core || typeof core !== 'object') return null;
	const r = core as Record<string, unknown>;
	const t = typeof r.type === 'string' ? r.type : '';
	if (typeEq(t, 'TOKEN')) return resolveRuleLiteral(r.content);
	if (isStringType(t)) return typeof r.value === 'string' ? r.value : null;
	return null;
}

export function ruleOf(body: string | RegExp): StringRule<'evaluate'> | PatternRule<'evaluate'>;
export function ruleOf(body: unknown, name?: string): Rule<'evaluate'>;
export function ruleOf(body: unknown, name?: string): Rule<'evaluate'> {
	if (body === undefined || body === null) throw new Error(name === undefined ? 'Undefined symbol' : `Rule '${name}' returned undefined.`);
	if (body instanceof ReferenceError) throw body;
	if (typeof body === 'string') return { type: STRING, value: body };
	if (body instanceof RegExp) return body.flags ? { type: PATTERN, value: body.source, flags: body.flags } : { type: PATTERN, value: body.source };
	if (isRecord(body) && typeof body.type === 'string') return body as unknown as Rule<'evaluate'>;
	throw new TypeError(`Invalid rule: ${String(body)}`);
}

export function symbolNames(rule: unknown, out: Set<string> = new Set()): Set<string> {
	if (Array.isArray(rule)) for (const r of rule) symbolNames(r, out);
	else if (isRecord(rule)) {
		if (rule.type === 'SYMBOL' && typeof rule.name === 'string') out.add(rule.name);
		for (const value of Object.values(rule)) symbolNames(value, out);
	}
	return out;
}

export function countSymbols(rule: unknown, sites: Map<string, number> = new Map()): Map<string, number> {
	if (Array.isArray(rule)) for (const r of rule) countSymbols(r, sites);
	else if (isRecord(rule)) {
		if (rule.type === 'SYMBOL' && typeof rule.name === 'string') sites.set(rule.name, (sites.get(rule.name) ?? 0) + 1);
		for (const value of Object.values(rule)) countSymbols(value, sites);
	}
	return sites;
}

export function fieldThrough(
	rules: Readonly<Record<string, unknown>>,
	rule: unknown,
	field: string,
	entered: ReadonlySet<string>,
	enters: (symbol: GrammarRecord) => boolean = () => true
): readonly string[] | undefined {
	const first = (values: readonly unknown[]): readonly string[] | undefined => {
		for (const value of values) {
			const found = fieldThrough(rules, value, field, entered, enters);
			if (found !== undefined) return found;
		}
		return undefined;
	};
	if (Array.isArray(rule)) return first(rule);
	if (!isRecord(rule)) return undefined;
	if (rule.type === 'FIELD' && rule.name === field) return [];
	if (OPAQUE_RULES.has(rule.type) && !isEnrichedField(rule)) return undefined;
	if (rule.type !== 'SYMBOL' || typeof rule.name !== 'string') return first(Object.values(rule));
	if (!isParserHiddenName(rule.name) || entered.has(rule.name) || !enters(rule)) return undefined;
	const rest = fieldThrough(rules, rules[rule.name], field, new Set([...entered, rule.name]), enters);
	return rest === undefined ? undefined : [rule.name, ...rest];
}

export const listEntryName = (entry: unknown): string | undefined =>
	typeof entry === 'string' ? entry : isRecord(entry) && typeof entry.name === 'string' ? entry.name : undefined;

export function listedNames(list: unknown): ReadonlySet<string> {
	return new Set((Array.isArray(list) ? list : []).flatMap((entry) => listEntryName(entry) ?? []));
}

export function supertypesOf(grammar: GrammarRecord): ReadonlySet<string> {
	return listedNames(grammar.supertypes);
}

export function nodelessNamesOf(grammar: { readonly supertypes?: unknown; readonly inline?: unknown }): (name: string) => boolean {
	const supertypes = listedNames(grammar.supertypes);
	const inlined = listedNames(grammar.inline);
	return (name) => isParserHiddenName(name) || supertypes.has(name) || inlined.has(name);
}

function ownSymbolNames(rule: unknown, out: Set<string> = new Set()): Set<string> {
	if (Array.isArray(rule)) for (const r of rule) ownSymbolNames(r, out);
	else if (isRecord(rule) && !(rule.type === 'ALIAS' && rule.named === true)) {
		if (rule.type === 'SYMBOL' && typeof rule.name === 'string') out.add(rule.name);
		for (const value of Object.values(rule)) ownSymbolNames(value, out);
	}
	return out;
}

const armSymbolNames = (rule: unknown): Set<string> => {
	const core = unwrapPrec(rule);
	if (!isRecord(core) || core.type !== 'CHOICE' || !Array.isArray(core.members)) return ownSymbolNames(rule);
	const out = new Set<string>();
	for (const member of core.members) {
		const arm = unwrapPrec(member);
		ownSymbolNames(isRecord(arm) && arm.type === 'ALIAS' && arm.named === true ? arm.content : member, out);
	}
	return out;
};

export function transparentReach(rules: GrammarRecord, from: string, stop: ReadonlySet<string>): Set<string> {
	const out = new Set<string>([from]);
	const queue = [from];
	while (queue.length > 0) {
		const at = queue.pop()!;
		for (const ref of (stop.has(at) ? armSymbolNames : ownSymbolNames)(rules[at])) {
			if (isParserHiddenName(ref) && ref in rules && !stop.has(ref) && !out.has(ref)) {
				out.add(ref);
				queue.push(ref);
			}
		}
	}
	return out;
}

export function subtypeNames(rules: GrammarRecord, rule: unknown): string[] {
	const core = unwrapPrec(rule);
	if (!isRecord(core)) return [];
	if (core.type === 'SYMBOL') return typeof core.name === 'string' && core.name in rules ? [core.name] : [];
	return core.type === 'CHOICE' && Array.isArray(core.members) ? core.members.flatMap((member) => subtypeNames(rules, member)) : [];
}

export const OPAQUE_RULES: ReadonlySet<unknown> = new Set(['FIELD', 'TOKEN', 'IMMEDIATE_TOKEN']);

export function replaceSymbols(rule: unknown, replace: (name: string) => string): unknown {
	if (Array.isArray(rule)) return rule.map((r) => replaceSymbols(r, replace));
	if (!isRecord(rule)) return rule;
	if (rule.type === 'SYMBOL' && typeof rule.name === 'string') return { ...rule, name: replace(rule.name) };
	const out: GrammarRecord = {};
	for (const [key, value] of Object.entries(rule)) out[key] = replaceSymbols(value, replace);
	return out;
}

export function refRule(ref: unknown): string | undefined {
	const node = unwrapPrec(ref);
	if (!isRecord(node)) return undefined;
	if (node.type === 'SYMBOL' && typeof node.name === 'string') return node.name;
	return node.type === 'ALIAS' ? refRule(node.content) : undefined;
}

export function refKind(ref: unknown): string | undefined {
	const node = unwrapPrec(ref);
	if (!isRecord(node)) return undefined;
	if (node.type === 'ALIAS' && node.named === true && typeof node.value === 'string') return node.value;
	return node.type === 'SYMBOL' && typeof node.name === 'string' && !isParserHiddenName(node.name) ? node.name : undefined;
}

export const aliasOf = (name: string, value: string): GrammarRecord => ({ type: 'ALIAS', content: { type: 'SYMBOL', name }, named: true, value });

export interface SymbolSource {
	readonly rules: Readonly<Record<string, AnyRule>>;
	readonly externals: ReadonlySet<string>;
	readonly hasSymbol: (name: string) => boolean;
	readonly isTerminal: (name: string) => boolean;
	readonly isInlined: (name: string) => boolean;
	readonly isHidden: (name: string) => boolean;
	readonly isSupertype: (name: string) => boolean;
	readonly isVisibleExternal: (name: string) => boolean;
}

export interface SymbolFacts {
	readonly rules: Readonly<Record<string, AnyRule>>;
	readonly externals: ReadonlySet<string>;
	readonly inline: ReadonlySet<string>;
	readonly supertypes: ReadonlySet<string>;
	readonly extras: ReadonlySet<string>;
	readonly visibleExternals: ReadonlySet<string>;
}

export type RuleListEntry = GrammarSymbolRule | GrammarStringRule | GrammarPatternRule;

export function ruleListEntryOf(value: unknown): RuleListEntry | undefined {
	if (typeof value === 'string' || value instanceof RegExp) return ruleListEntryOf(ruleOf(value));
	if (value === null || typeof value !== 'object') return undefined;
	const rule = value as { readonly type?: unknown; readonly name?: unknown; readonly value?: unknown; readonly flags?: unknown };
	if (rule.type === SYMBOL && typeof rule.name === 'string') return { type: SYMBOL, name: rule.name };
	if (rule.type === STRING && typeof rule.value === 'string') return { type: STRING, value: rule.value };
	if (rule.type === PATTERN && typeof rule.value === 'string') {
		return typeof rule.flags === 'string' && rule.flags !== '' ? { type: PATTERN, value: rule.value, flags: rule.flags } : { type: PATTERN, value: rule.value };
	}
	return undefined;
}

export type PrecedenceEntry = Extract<RuleListEntry, { readonly type: typeof SYMBOL | typeof STRING }>;

export function precedenceEntryOf(entry: unknown): PrecedenceEntry | undefined {
	const listed = ruleListEntryOf(entry);
	return listed?.type === PATTERN ? undefined : listed;
}

export interface RuleListParts {
	readonly names: string[];
	readonly literals: string[];
	readonly patterns: string[];
}

export function ruleListParts(rules: readonly RuleListEntry[]): RuleListParts {
	const parts: RuleListParts = { names: [], literals: [], patterns: [] };
	for (const rule of rules) {
		switch (rule.type) {
			case SYMBOL:
				parts.names.push(rule.name);
				break;
			case STRING:
				parts.literals.push(rule.value);
				break;
			case PATTERN:
				parts.patterns.push(rule.value);
				break;
			default:
				assertNever(rule);
		}
	}
	return parts;
}

export function nodelessExtrasSource(extras: readonly RuleListEntry[], rules: Readonly<Record<string, AnyRule>>): string | undefined {
	const { names, literals, patterns } = ruleListParts(extras);
	const symbolSources = names.filter(isParserHiddenName).flatMap((name) => {
		const rule = rules[name];
		const source = rule === undefined ? null : ruleToRegexSource(rule);
		return source === null ? [] : [source];
	});
	const sources = [...patterns, ...literals.map(escapeRegexLiteral), ...symbolSources];
	return sources.length === 0 ? undefined : unboundedLoop(sources.map((source) => `(?:${source})`).join('|'), '+');
}

export function nodelessExtrasRun(extras: readonly RuleListEntry[], rules: Readonly<Record<string, AnyRule>>): RegExp | undefined {
	const source = nodelessExtrasSource(extras, rules);
	if (source === undefined) return undefined;
	const compiled = compileAnchoredPattern(source);
	if ('error' in compiled) throw new Error(`extras: the lexical extras do not compile as a JavaScript RegExp: ${compiled.error.message}`);
	return compiled.regex;
}

export function symbolFactsOf(grammar: {
	readonly rules: Readonly<Record<string, AnyRule>>;
	readonly externals: readonly RuleListEntry[];
	readonly inline: Iterable<string>;
	readonly supertypes: Iterable<string>;
	readonly extras: readonly RuleListEntry[];
	readonly visibleAs?: Readonly<Record<string, string>>;
}): SymbolFacts {
	return {
		rules: grammar.rules,
		externals: new Set(ruleListParts(grammar.externals).names),
		inline: new Set(grammar.inline),
		supertypes: new Set(grammar.supertypes),
		extras: new Set(ruleListParts(grammar.extras).names),
		visibleExternals: new Set(Object.keys(grammar.visibleAs ?? {}))
	};
}

export interface InlineAtReferenceCtx {
	readonly symbols: SymbolSource;
	readonly inlineNames: ReadonlySet<string>;
	readonly selfReferencing: Map<string, boolean>;
}

export function inlinesAtReference(name: string, ctx: InlineAtReferenceCtx): boolean {
	const { symbols } = ctx;
	if (symbols.isSupertype(name)) return false;
	const target = symbols.rules[name];
	if (target !== undefined && isSelfReferencing(name, target, ctx)) return false;
	if (ctx.inlineNames.has(name)) return true;
	if (!symbols.isHidden(name)) return false;
	if (symbols.isTerminal(name) && (target !== undefined || symbols.isVisibleExternal(name))) return false;
	return !(target !== undefined && isLiteralChoiceContent(target));
}

const selfReferenceWalker = new RuleWalker<AnyRule>({});

function isSelfReferencing(name: string, body: AnyRule, ctx: InlineAtReferenceCtx): boolean {
	let known = ctx.selfReferencing.get(name);
	if (known === undefined) {
		known = selfReferenceWalker.find(body, (rule) => rule.type === SYMBOL && rule.name === name) !== undefined;
		ctx.selfReferencing.set(name, known);
	}
	return known;
}

export type TokenShape = { readonly type: string; readonly value?: unknown; readonly content?: TokenShape };

interface ExtractedToken {
	readonly key: string;
	readonly anonymous: boolean;
}

function extractedToken(rule: TokenShape): ExtractedToken | undefined {
	const params: string[] = [];
	let tokenized = false;
	let current = rule;
	for (;;) {
		if (isTokenWrapperType(current.type)) {
			tokenized = true;
			if (isImmediateToken(current)) params.push('immediate');
		} else if (isPrecWrapper(current)) {
			params.push(`${current.type}:${String(current.value)}`);
		} else break;
		current = current.content!;
	}
	if (!tokenized && params.length > 0) return undefined;
	if (!tokenized && current.type !== STRING && current.type !== PATTERN) return undefined;
	const inner = current.type === STRING || current.type === PATTERN ? `${current.type}:${String(current.value)}` : JSON.stringify(stripRuleAnnotations(current));
	return { key: [...params.sort(), inner].join('|'), anonymous: current.type === STRING };
}

function stripRuleAnnotations(rule: unknown): unknown {
	if (Array.isArray(rule)) return rule.map(stripRuleAnnotations);
	if (rule === null || typeof rule !== 'object') return rule;
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(rule)) {
		if (key === 'annotations' || key === 'id') continue;
		out[key] = stripRuleAnnotations(value);
	}
	return out;
}

export function choiceArmsOf<R extends AnyRule>(content: R): readonly R[] | undefined {
	const rule: AnyRule = content;
	if (rule.type !== CHOICE || optionalContentOf(rule) !== undefined) return undefined;
	return (rule.members as unknown as readonly R[]).flatMap((m) => choiceArmsOf(m) ?? [m]);
}

export function isInlineTokenBody(rule: AnyRule): boolean {
	const root = unwrapPrec(rule) as AnyRule;
	return root.type === PATTERN || isTokenWrapperType(root.type);
}

export function isTerminalRootRule(rule: AnyRule): boolean {
	return isInlineTokenBody(rule) || (unwrapPrec(rule) as AnyRule).type === STRING;
}

export function terminalContentOf(content: AnyRule, isTerminalSymbol: (name: string) => boolean): boolean {
	const root = unwrapPrec(content) as AnyRule;
	if (root.type === SYMBOL) return isTerminalSymbol(root.name);
	if (isTerminalRootRule(root)) return true;
	if (root.type === ALIAS) return terminalContentOf(root.content, isTerminalSymbol);
	const arms = choiceArmsOf(root);
	return arms !== undefined && arms.every((arm) => terminalContentOf(arm, isTerminalSymbol));
}

export function lexesAsOneToken(rule: TokenShape): boolean {
	return extractedToken(rule) !== undefined;
}

export function selfReferentialFoldOf(name: string, rule: Rule<'link'>): { separator: Rule<'link'> } | undefined {
	if (rule.type !== CHOICE) return undefined;
	const fieldOf = (member: Rule<'link'>): string | undefined => (member.type === FIELD ? member.name : undefined);
	const operandOf = (member: Rule<'link'>): Rule<'link'> => (member.type === FIELD ? member.content : member);
	const isSelfRef = (member: Rule<'link'>): boolean => {
		const content = operandOf(member);
		return (
			content.type === SYMBOL &&
			content.name === name &&
			isParserHiddenName(content.name) &&
			(content as { aliasedTo?: string }).aliasedTo === undefined
		);
	};
	let fields: readonly [string | undefined, string | undefined] | undefined;
	let separator: Rule<'link'> | undefined;
	let sawSelfRef = false;
	for (const arm of rule.members) {
		if (arm.type !== SEQ || arm.members.length !== 3) return undefined;
		const [m0, sep, m2] = arm.members;
		if (m0 === undefined || sep === undefined || m2 === undefined || sep.type !== STRING) return undefined;
		if (fields === undefined) fields = [fieldOf(m0), fieldOf(m2)];
		else if (fieldOf(m0) !== fields[0] || fieldOf(m2) !== fields[1]) return undefined;
		if (separator === undefined) separator = sep;
		else if (separator.type !== STRING || separator.value !== sep.value) return undefined;
		if (isSelfRef(m0)) sawSelfRef = true;
		else if (isSelfRef(m2)) return undefined;
	}
	if (!sawSelfRef || separator === undefined) return undefined;
	return { separator };
}

export function exclusiveFieldChoiceBranches<P extends PhaseName>(
	member: Rule<P>,
	rulesBag: Record<string, Rule<P>>
): readonly Rule<P>[] | undefined {
	let target: Rule<P> | undefined = member;
	if (isSymbolType((member as { type?: string }).type)) {
		const name = (member as { name?: string }).name;
		if (typeof name !== 'string' || !name.startsWith('_')) return undefined;
		target = rulesBag[name];
	}
	if (!target || !isChoiceType((target as { type?: string }).type)) return undefined;
	const branches = (target as unknown as { members?: Rule<P>[] }).members;
	if (!Array.isArray(branches) || branches.length < 2) return undefined;
	const names = new Set<string>();
	for (const branch of branches) {
		if (!isFieldType((branch as { type?: string }).type)) return undefined;
		const name = (branch as { name?: string }).name;
		if (typeof name !== 'string') return undefined;
		names.add(name);
	}
	return names.size === branches.length ? branches : undefined;
}

export function normalizeMember(m: unknown): {
	type: string;
	value?: string;
	content?: unknown;
	members?: unknown[];
	name?: string;
} {
	if (typeof m === 'string' || m instanceof RegExp) return ruleOf(m);
	return (m as { type: string }) ?? { type: 'UNKNOWN' };
}

export function withOptionalContent<R extends RuleLike>(rule: R, content: R): R {
	if (rule.type === OPTIONAL) return { ...rule, content };
	const members = (rule as unknown as { members: readonly R[] }).members;
	const first = members.findIndex((m) => !isBlank(m));
	return { ...rule, members: members.flatMap((m, i) => (i === first ? [content] : isBlank(m) ? [m] : [])) };
}

export function optionalSeqBodyOf<R extends RuleLike>(rule: R): R | undefined {
	const content = optionalContentOf(rule);
	return content !== undefined && content.type === SEQ ? content : undefined;
}

export function listSeparatorOfOptionalSeq<P extends PhaseName>(rule: Rule<P>, symbols: SymbolSource): string | null {
	const seqBody = optionalSeqBodyOf(rule);
	if (seqBody === undefined) return null;
	const seqMembers = (seqBody as unknown as { members?: Rule<P>[] }).members;
	if (!Array.isArray(seqMembers)) return null;
	for (const m of seqMembers) {
		if (!isRepeatType((m as { type?: string }).type)) continue;
		const sepAttr = (m as { separator?: unknown }).separator;
		if (typeof sepAttr === 'string') return sepAttr;
		const content = (m as { content?: RuntimeRule }).content;
		if (content) {
			const detected = separatorOf(content, symbols);
			if (detected) {
				const sep = detected.separator;
				if (typeEq(sep.type, 'STRING')) return (sep as { value?: unknown }).value as string;
				if (typeEq(sep.type, 'CHOICE')) {
					const lit = leadingLiteralOf(sep);
					if (lit !== null) return lit;
				}
			}
		}
	}
	return null;
}

export function optionalStringLiteral<P extends PhaseName>(rule: Rule<P>): string | null {
	const inner = optionalContentOf(rule);
	if (inner === undefined) return null;
	const innerN = normalizeMember(inner);
	if (isStringType(innerN.type) && typeof innerN.value === 'string') return innerN.value;
	return null;
}

export function separatedListElementName<P extends PhaseName>(rule: Rule<P>): string | null {
	const t = (rule as { type?: string }).type;
	if (typeof t !== 'string') return null;
	if (isFieldType(t)) {
		const { name, content } = rule as { name?: unknown; content?: Rule<P> };
		if (isEnrichedField(rule)) return content ? separatedListElementName(content) : null;
		return typeof name === 'string' ? name : null;
	}
	if (isSymbolType(t)) {
		const name = (rule as { name?: unknown }).name;
		return typeof name === 'string' ? name.replace(/^_+/, '') : null;
	}
	if (isChoiceType(t)) {
		const members = (rule as { members?: Rule<P>[] }).members;
		if (Array.isArray(members) && members.length === 1) return separatedListElementName(members[0]!);
		return null;
	}
	if (isPrecWrapper(rule as { type: string }) || typeEq(t, 'ALIAS')) {
		const content = (rule as { content?: Rule<P> }).content;
		return content ? separatedListElementName(content) : null;
	}
	return null;
}

type RuleStep = number | 'content';

interface TerminatedList<P extends PhaseName> {
	element: Rule<P>;
	separator: Rule<P>;
	elementSites: RuleStep[][];
}

function fieldNameOf(rule: unknown): string | undefined {
	return isFieldType((rule as { type?: string }).type ?? '') ? (rule as { name: string }).name : undefined;
}

function unfielded(rule: unknown): AnyRule {
	return (fieldNameOf(rule) === undefined ? rule : (rule as { content: unknown }).content) as AnyRule;
}

function sameElementRule<P extends PhaseName>(a: Rule<P>, b: Rule<P>): boolean {
	const [nameA, nameB] = [fieldNameOf(a), fieldNameOf(b)];
	if (nameA !== undefined && nameB !== undefined && nameA !== nameB) return false;
	return rulesEqual(unfielded(a) as RuntimeRule, unfielded(b) as RuntimeRule);
}

function membersOf<P extends PhaseName>(rule: Rule<P>): Rule<P>[] {
	const members = (rule as unknown as { members?: Rule<P>[] }).members;
	return Array.isArray(members) ? members : [];
}

function separatorPairOfRepeat<P extends PhaseName>(rule: Rule<P>, symbols: SymbolSource) {
	if (!isRepeatType((rule as { type?: string }).type)) return null;
	const content = (rule as { content?: RuntimeRule }).content;
	const pair = content ? separatorOf(content, symbols) : null;
	return pair === null ? null : { ...pair, elementStep: membersOf(content as Rule<P>).indexOf(pair.content as Rule<P>) };
}

function optionalStepOf<P extends PhaseName>(rule: Rule<P>): { content: Rule<P>; step: RuleStep } | undefined {
	const content = optionalContentOf(rule);
	if (content === undefined) return undefined;
	const index = rule.type === OPTIONAL ? -1 : membersOf(rule).indexOf(content);
	return { content, step: index === -1 ? 'content' : index };
}

function suffixTerminatedList<P extends PhaseName>(members: Rule<P>[], symbols: SymbolSource): TerminatedList<P> | null {
	if (members.length !== 3) return null;
	const [head, repeat, tail] = members as [Rule<P>, Rule<P>, Rule<P>];
	const headPair = separatorOf(head as RuntimeRule, symbols);
	const pair = separatorPairOfRepeat(repeat, symbols);
	const last = optionalStepOf(tail);
	if (headPair?.trailing !== true || pair?.trailing !== true || last === undefined) return null;
	const element = pair.content as Rule<P>;
	if (!rulesEqual(headPair.separator, pair.separator)) return null;
	if (!typeEq((repeat as { type?: string }).type, 'REPEAT')) return null;
	if (!sameElementRule(headPair.content as Rule<P>, element) || !sameElementRule(last.content, element)) return null;
	return {
		element,
		separator: pair.separator as Rule<P>,
		elementSites: [[0, membersOf(head).indexOf(headPair.content as Rule<P>)], [1, 'content', pair.elementStep], [2, last.step]]
	};
}

function choiceTerminatedList<P extends PhaseName>(members: Rule<P>[], symbols: SymbolSource): TerminatedList<P> | null {
	if (members.length !== 2) return null;
	const [head, rest] = members as [Rule<P>, Rule<P>];
	const arms = membersOf(rest);
	if (!isChoiceType((rest as { type?: string }).type) || arms.length !== 2) return null;
	const moreAt = arms.findIndex((arm) => isSeqType((arm as { type?: string }).type));
	if (moreAt === -1) return null;
	const more = membersOf(arms[moreAt]!);
	if (more.length !== 2 || !typeEq((more[0] as { type?: string }).type, 'REPEAT1')) return null;
	const pair = separatorPairOfRepeat(more[0]!, symbols);
	const flank = optionalContentOf(more[1]!);
	if (pair === null || pair.trailing === true || flank === undefined) return null;
	const element = pair.content as Rule<P>;
	if (!rulesEqual(flank as RuntimeRule, pair.separator) || !rulesEqual(arms[1 - moreAt] as RuntimeRule, pair.separator)) return null;
	if (!sameElementRule(head, element)) return null;
	return { element, separator: pair.separator as Rule<P>, elementSites: [[0], [1, moreAt, 0, 'content', pair.elementStep]] };
}

function terminatedListOf<P extends PhaseName>(body: Rule<P>, symbols: SymbolSource): TerminatedList<P> | null {
	if (!isSeqType((body as { type?: string }).type)) return null;
	const members = membersOf(body);
	return suffixTerminatedList(members, symbols) ?? choiceTerminatedList(members, symbols);
}

function mapRuleAt<P extends PhaseName>(rule: Rule<P>, path: readonly RuleStep[], fn: (site: Rule<P>) => Rule<P>): Rule<P> {
	const [step, ...rest] = path;
	if (step === undefined) return fn(rule);
	if (step === 'content') {
		const optional = rule.type === CHOICE ? optionalContentOf(rule) : undefined;
		if (optional !== undefined) return withOptionalContent(rule, mapRuleAt(optional, rest, fn));
		return { ...rule, content: mapRuleAt((rule as unknown as { content: Rule<P> }).content, rest, fn) } as Rule<P>;
	}
	const members = membersOf(rule).slice();
	members[step] = mapRuleAt(members[step]!, rest, fn);
	return { ...rule, members } as Rule<P>;
}

export function mapListElements<P extends PhaseName>(
	body: Rule<P>,
	symbols: SymbolSource,
	fn: (element: Rule<P>) => Rule<P>
): Rule<P> | null {
	const sites = separatedListBodyInfo(body, symbols)?.elementSites;
	return sites === undefined ? null : sites.reduce((rule, site) => mapRuleAt(rule, site, fn), body);
}

export interface SeparatedListBodyInfo<P extends PhaseName = 'normalize'> {
	elementName: string | null;
	flankCarrying: boolean;
	form: 'head' | 'leading' | 'tail' | 'terminated';
	element: Rule<P>;
	outerElement?: Rule<P>;
	separatorRule: Rule<P>;
	flatMembers: Rule<P>[];
	repeat?: Rule<P>;
	leading?: SeparatorFlank;
	trailing?: SeparatorFlank;
	flanks?: readonly Rule<P>[];
	carrier?: Rule<P>;
	final?: Rule<P>;
	finalKinds?: readonly string[];
	singleElementNoTrailingKinds?: readonly string[];
	lastElementNoTrailingKinds?: readonly string[];
	elementSites?: readonly (readonly RuleStep[])[];
}

export type SeparatorFlank = 'mandatory' | 'optional';

function visibleSymbolOf(rule: unknown): string | undefined {
	const root = unwrapPrec(rule) as { type?: string; content?: { type?: string } };
	return isSymbolType(root.type ?? '') || (root.type === 'ALIAS' && isSymbolType(root.content?.type ?? '')) ? refKind(root) : undefined;
}

function admitsSymbol(rule: AnyRule, name: string, symbols: SymbolSource, seen: Set<string> = new Set()): boolean {
	const root = unwrapPrec(rule) as AnyRule;
	if (isFieldType(root.type)) return admitsSymbol((root as { content: AnyRule }).content, name, symbols, seen);
	const arms = choiceArmsOf(root);
	if (arms !== undefined) return arms.some((arm) => admitsSymbol(arm, name, symbols, seen));
	if (visibleSymbolOf(root) === name) return true;
	if (!isSymbolType(root.type)) return false;
	const ref = (root as { name: string }).name;
	if ((!isParserHiddenName(ref) && !symbols.isSupertype(ref)) || seen.has(ref)) return false;
	seen.add(ref);
	const body = symbols.rules[ref];
	return body !== undefined && admitsSymbol(body, name, symbols, seen);
}

function finalKindsOf<P extends PhaseName>(last: Rule<P>, element: Rule<P>): readonly string[] | undefined {
	const [lastField, elementField] = [fieldNameOf(last), fieldNameOf(element)];
	if (lastField !== undefined && elementField !== undefined && lastField !== elementField) return undefined;
	const arms = choiceArmsOf(unfielded(last)) as readonly Rule<P>[] | undefined;
	if (arms === undefined) return undefined;
	const held = unfielded(element) as Rule<P>;
	const elementArms = (choiceArmsOf(held as AnyRule) as readonly Rule<P>[] | undefined) ?? [held];
	if (!elementArms.every((e) => arms.some((arm) => sameElementRule(arm, e)))) return undefined;
	const kinds = arms.filter((arm) => !elementArms.some((e) => sameElementRule(arm, e))).map(visibleSymbolOf);
	return kinds.length > 0 && kinds.every((kind) => kind !== undefined) ? (kinds as string[]) : undefined;
}

function listBesideLoneElements<P extends PhaseName>(body: Rule<P>, symbols: SymbolSource): SeparatedListBodyInfo<P> | null {
	if (!isChoiceType((body as { type?: string }).type ?? '')) return null;
	const arms = membersOf(body);
	const lists = arms.map((arm) => (isSeqType((arm as { type?: string }).type) ? separatedListBodyInfo(arm, symbols) : null));
	const listAt = lists.findIndex((info) => info?.elementSites !== undefined);
	if (listAt === -1 || arms.length < 2) return null;
	const list = lists[listAt]!;
	const lone = arms.filter((_, i) => i !== listAt).map((arm) => visibleSymbolOf(unfielded(arm)));
	if (!lone.every((kind) => kind !== undefined && admitsSymbol((list.final ?? list.element) as AnyRule, kind, symbols))) return null;
	return {
		...list,
		elementSites: arms.flatMap((_, i) => (i === listAt ? list.elementSites!.map((site) => [i, ...site]) : [[i]])),
		...(list.form === 'terminated' ? { singleElementNoTrailingKinds: lone as string[] } : {})
	};
}

interface AddedLastElement<P extends PhaseName> {
	readonly element: Rule<P>;
	readonly kind: string;
	readonly site: readonly RuleStep[];
}

function addedLastElementOf<P extends PhaseName>(
	flank: Rule<P>,
	element: Rule<P>,
	isSeparator: (rule: Rule<P> | undefined) => boolean,
	symbols: SymbolSource
): AddedLastElement<P> | undefined {
	const run = optionalStepOf(flank);
	if (run === undefined || !isSeqType((run.content as { type?: string }).type)) return undefined;
	const members = membersOf(run.content);
	const last = members.length === 2 && isSeparator(members[0]) ? optionalStepOf(members[1]!) : undefined;
	const kind = last === undefined ? undefined : visibleSymbolOf(unfielded(last.content));
	if (last === undefined || kind === undefined || admitsSymbol(element as AnyRule, kind, symbols)) return undefined;
	return { element: last.content, kind, site: [run.step, 1, last.step] };
}

function withAddedArm<P extends PhaseName>(element: Rule<P>, added: Rule<P>): Rule<P> {
	const held = unfielded(element);
	const arms = { type: CHOICE, members: [...(choiceArmsOf(held) ?? [held]), unfielded(added)] };
	return (fieldNameOf(element) === undefined ? arms : { ...element, content: arms }) as Rule<P>;
}

export function separatedListBodyInfo<P extends PhaseName>(body: Rule<P>, symbols: SymbolSource): SeparatedListBodyInfo<P> | null {
	const besideLone = listBesideLoneElements(body, symbols);
	if (besideLone !== null) return besideLone;
	if (!isSeqType((body as { type?: string }).type)) return null;
	const members = (body as unknown as { members?: Rule<P>[] }).members;
	if (!Array.isArray(members) || members.length === 0) return null;

	const terminated = terminatedListOf(body, symbols);
	if (terminated !== null) {
		return {
			elementName: separatedListElementName(terminated.element),
			flankCarrying: true,
			form: 'terminated' as const,
			element: terminated.element,
			separatorRule: terminated.separator,
			flatMembers: members,
			elementSites: terminated.elementSites
		};
	}

	const separatorRepeatOf = (m: Rule<P>) => {
		if (!isRepeatType((m as { type?: string }).type)) return null;
		const content = (m as { content?: RuntimeRule }).content;
		return content ? separatorOf(content, symbols) : null;
	};

	if (members.length >= 2 && !members.some((m) => separatorRepeatOf(m) !== null)) {
		const nestedIdx = members.findIndex((m) => {
			if (!isSeqType((m as { type?: string }).type)) return false;
			const inner = (m as unknown as { members?: Rule<P>[] }).members;
			return Array.isArray(inner) && inner.some((im) => separatorRepeatOf(im) !== null);
		});
		if (nestedIdx !== -1) {
			const headMembers = (members[nestedIdx] as unknown as { members: Rule<P>[] }).members;
			const flattened = separatedListBodyInfo({
				...body,
				members: [...members.slice(0, nestedIdx), ...headMembers, ...members.slice(nestedIdx + 1)]
			} as Rule<P>, symbols);
			if (flattened === null) return null;
			const elementSites = flattened.elementSites?.map(([at, ...rest]) => {
				const within = (at as number) - nestedIdx;
				if (within < 0) return [at!, ...rest];
				return within < headMembers.length ? [nestedIdx, within, ...rest] : [nestedIdx + 1 + within - headMembers.length, ...rest];
			});
			return { ...flattened, carrier: members[nestedIdx]!, ...(elementSites === undefined ? {} : { elementSites }) };
		}
	}

	const repeatIdx = members.findIndex((m) => separatorRepeatOf(m) !== null);
	if (repeatIdx === -1) return null;
	const detected = separatorRepeatOf(members[repeatIdx]!)!;
	const separatorIsChoice = typeEq(detected.separator.type, 'CHOICE');
	const separatorArms = separatorIsChoice ? membersOf(detected.separator as Rule<P>) : [];
	const isSeparatorArm = (rule: Rule<P>): boolean =>
		[detected.separator as Rule<P>, ...separatorArms].some((s) => rulesEqual(rule as RuntimeRule, s as RuntimeRule));
	const isSeparator = (rule: Rule<P> | undefined): boolean =>
		rule !== undefined &&
		(isSeparatorArm(rule) || (separatorIsChoice && isChoiceType((rule as { type?: string }).type ?? '') && membersOf(rule).some(isSeparatorArm)));
	const elementName = separatedListElementName(detected.content as Rule<P>);

	if (detected.trailing !== true) {
		if (repeatIdx === 0) {
			if (!typeEq((members[0] as { type?: string }).type, 'REPEAT1')) return null;
			if (members.length !== 2) return null;
			if (!isSeparator(optionalContentOf(members[1]!))) return null;
			return {
				elementName,
				flankCarrying: true,
				form: 'leading' as const,
				element: detected.content as Rule<P>,
				separatorRule: detected.separator as Rule<P>,
				flatMembers: members,
				repeat: members[0]!,
				leading: 'mandatory' as const,
				trailing: 'optional' as const,
				flanks: [members[1]!]
			};
		}
		const head = members[repeatIdx - 1]!;
		if (!sameElementRule(head, detected.content as Rule<P>)) return null;
		let flankCarrying = separatorIsChoice;
		let leading: SeparatorFlank | undefined;
		let trailing: SeparatorFlank | undefined;
		let added: AddedLastElement<P> | undefined;
		const pairAt = separatorPairOfRepeat(members[repeatIdx]!, symbols)?.elementStep ?? -1;
		const flanks: Rule<P>[] = [];
		const flank = (i: number, presence: SeparatorFlank): void => {
			flanks.push(members[i]!);
			if (i < repeatIdx) leading = presence;
			else trailing = presence;
		};
		for (const [i, m] of members.entries()) {
			if (i === repeatIdx || i === repeatIdx - 1) continue;
			const inner = optionalContentOf(m);
			if (inner === undefined && isSeparator(m)) {
				flank(i, 'mandatory');
				continue;
			}
			if (isSeparator(inner)) {
				flankCarrying = true;
				flank(i, 'optional');
				continue;
			}
			added = pairAt !== -1 && i === repeatIdx + 1 && i === members.length - 1 ? addedLastElementOf(m, detected.content as Rule<P>, isSeparator, symbols) : undefined;
			if (added === undefined) return null;
			flankCarrying = true;
			flank(i, 'optional');
		}
		return {
			elementName,
			flankCarrying,
			form: 'head' as const,
			element: detected.content as Rule<P>,
			outerElement: head,
			separatorRule: detected.separator as Rule<P>,
			flatMembers: members,
			repeat: members[repeatIdx]!,
			leading,
			trailing,
			flanks,
			...(added === undefined
				? {}
				: {
						final: withAddedArm(detected.content as Rule<P>, added.element),
						finalKinds: [added.kind],
						lastElementNoTrailingKinds: [added.kind],
						elementSites: [[repeatIdx - 1], [repeatIdx, 'content' as const, pairAt], [repeatIdx + 1, ...added.site]]
					})
		};
	}

	if (repeatIdx !== 0 || members.length < 2) return null;
	const tail = optionalContentOf(members[1]!);
	if (tail === undefined) {
		const finalKinds = finalKindsOf(members[1]!, detected.content as Rule<P>);
		const flank = members[2];
		if (finalKinds === undefined && !sameElementRule(members[1]!, detected.content as Rule<P>)) return null;
		if (members.length > 3 || (flank !== undefined && !isSeparator(optionalContentOf(flank)))) return null;
		return {
			elementName,
			flankCarrying: true,
			form: 'tail' as const,
			element: detected.content as Rule<P>,
			separatorRule: detected.separator as Rule<P>,
			flatMembers: members,
			repeat: members[0]!,
			...(flank === undefined ? {} : { trailing: 'optional' as const, flanks: [flank] }),
			final: members[1]!,
			...(finalKinds === undefined ? {} : { finalKinds })
		};
	}
	if (members.length !== 2 || !sameElementRule(tail, detected.content as Rule<P>)) return null;
	return {
		elementName,
		flankCarrying: true,
		form: 'tail' as const,
		element: detected.content as Rule<P>,
		outerElement: tail,
		separatorRule: detected.separator as Rule<P>,
		flatMembers: members,
		repeat: members[0]!,
		trailing: 'optional' as const
	};
}

export function choicesAreListPositions<P extends PhaseName>(info: SeparatedListBodyInfo<P> | null): boolean {
	return info !== null && (info.form === 'terminated' || info.final !== undefined);
}

export function fieldedHeadListOf<P extends PhaseName>(rule: Rule<P>, symbols: SymbolSource): (SeparatedListBodyInfo<P> & { readonly elementName: string }) | null {
	const info = separatedListBodyInfo(unwrapPrec(rule) as Rule<P>, symbols);
	return info?.form === 'head' && info.final === undefined && isFieldType(info.element.type) && info.elementName !== null ? { ...info, elementName: info.elementName } : null;
}

export function flattenedListBody<R>(body: R, symbols: SymbolSource): R {
	if (!isSeqType((body as { type?: string }).type)) return body;
	const info = separatedListBodyInfo(body as unknown as Rule<'normalize'>, symbols);
	if (info === null || !info.flankCarrying || info.form !== 'head') return body;
	const members = (body as unknown as { members: unknown[] }).members;
	return info.flatMembers === members ? body : ({ ...(body as object), members: info.flatMembers } as R);
}

export function armLeadingSymbolName<P extends PhaseName>(
	rule: Rule<P>,
	rulesBag: Record<string, Rule<P>>,
	seen: Set<Rule<P>> = new Set()
): string | undefined {
	if (seen.has(rule)) return undefined;
	seen.add(rule);
	const t = (rule as { type?: string }).type;
	if (typeof t !== 'string') return undefined;
	const optional = optionalContentOf(rule);
	if (optional !== undefined) return armLeadingSymbolName(optional, rulesBag, seen);
	if (isSymbolType(t)) {
		const name = (rule as { name?: string }).name;
		if (typeof name !== 'string') return undefined;
		const body = rulesBag[name];
		if (body?.hidden !== true) return name;
		return body ? (armLeadingSymbolName(body, rulesBag, seen) ?? name) : name;
	}
	if (isSeqType(t)) {
		const members = (rule as unknown as { members?: Rule<P>[] }).members;
		const first = Array.isArray(members) ? members[0] : undefined;
		return first ? armLeadingSymbolName(first, rulesBag, seen) : undefined;
	}
	if (isChoiceType(t)) {
		return undefined;
	}
	const content = (rule as { content?: Rule<P> }).content;
	return content ? armLeadingSymbolName(content, rulesBag, seen) : undefined;
}

export function armStartsWithSymbol<P extends PhaseName>(
	rule: Rule<P>,
	collidingLeadingNames: ReadonlySet<string>,
	rulesBag: Record<string, Rule<P>>
): boolean {
	if (collidingLeadingNames.size === 0) return false;
	const name = armLeadingSymbolName(rule, rulesBag);
	return name !== undefined && collidingLeadingNames.has(name);
}

export function isLiteralChoiceContent<P extends PhaseName>(rule: Rule<P>): boolean {
	if (isStringType((rule as { type?: string }).type as string)) return true;
	if (isChoiceType((rule as { type?: string }).type as string)) {
		const members = (rule as unknown as { members?: Rule<P>[] }).members;
		return Array.isArray(members) && members.every((m) => isLiteralChoiceContent(m));
	}
	return false;
}

export function isHiddenKind(name: string, inlineList?: readonly string[]): boolean {
	if (name.startsWith('_')) return true;
	if (inlineList && inlineList.includes(name)) return true;
	return false;
}

export function isNonInlinableLeafShape(rule: AnyRule): boolean {
	if (isEnumChoiceRule(rule)) return true;
	return rule.type === SUPERTYPE || rule.type === PATTERN || rule.type === STRING;
}

export function isHiddenRule(name: string, rules: Readonly<Record<string, AnyRule>>): boolean {
	return rules[name]?.hidden === true;
}

export function isComplexBody(rule: { readonly type: string; readonly members?: unknown; readonly content?: unknown }): boolean {
	switch (rule.type) {
		case SEQ:
			return Array.isArray(rule.members) && rule.members.length >= 2;
		case CHOICE:
			return isArmChoice(rule) && Array.isArray(rule.members) && rule.members.length >= 2;
		case REPEAT:
		case REPEAT1: {
			const content = rule.content as { readonly type?: unknown } | undefined;
			if (content === undefined || typeof content.type !== 'string') return false;
			return content.type !== STRING && content.type !== SYMBOL && content.type !== PATTERN;
		}
		default:
			return false;
	}
}

export function onlyAliasedSymbols(bodies: Iterable<unknown>): ReadonlySet<string> {
	const bare = new Set<string>();
	const aliased = new Set<string>();
	const visit = (node: unknown, underAlias: boolean): void => {
		if (node === null || typeof node !== 'object') return;
		const rule = node as { type?: unknown; name?: unknown; named?: unknown; members?: unknown; content?: unknown };
		if (rule.type === SYMBOL && typeof rule.name === 'string') {
			(underAlias ? aliased : bare).add(rule.name);
			return;
		}
		if (Array.isArray(rule.members)) for (const member of rule.members) visit(member, false);
		if (rule.content !== undefined) visit(rule.content, rule.type === ALIAS && rule.named !== false);
	};
	for (const body of bodies) visit(body, false);
	return new Set([...aliased].filter((name) => !bare.has(name)));
}

export function deriveComplexAliasTargetHidden(rules: Record<string, AnyRule>): ReadonlySet<string> {
	const walker = new RuleWalker<AnyRule>();
	const candidates = new Set<string>();
	for (const rule of Object.values(rules)) {
		walker.fold(rule, candidates, (acc, r) => {
			if (r.type === ALIAS && r.named && r.content.type === SYMBOL && rules[r.content.name]?.hidden === true) {
				acc.add(r.content.name);
			}
			if (r.type === SYMBOL && (r as { aliasedTo?: string }).aliasedTo !== undefined && rules[r.name]?.hidden === true) {
				acc.add(r.name);
			}
			return acc;
		});
	}

	const out = new Set<string>();
	for (const name of candidates) {
		const body = rules[name];
		if (body && isComplexBody(body as Rule<'evaluate'>)) out.add(name);
	}
	return out;
}

export function armsDifferOnlyByLiteralChoice<P extends PhaseName>(
	a: Rule<P>,
	b: Rule<P>,
	symbols?: Pick<SymbolSource, 'rules' | 'isHidden' | 'isInlined'>,
	kwRules?: Readonly<Record<string, unknown>>
): boolean {
	const fixedTokenText = (name: string): string | null =>
		symbols !== undefined && (symbols.isHidden(name) || symbols.isInlined(name)) ? symbolLiteralOf(name, symbols.rules, kwRules) : null;
	const literalTexts = (rule: unknown): readonly string[] | null => {
		const core = unwrapPrec(rule) as { type?: string; value?: unknown; name?: unknown; members?: unknown };
		const type = typeof core?.type === 'string' ? core.type : '';
		if (isStringType(type)) return typeof core.value === 'string' ? [core.value] : null;
		if (isSymbolType(type)) {
			const text = typeof core.name === 'string' ? fixedTokenText(core.name) : null;
			return text === null ? null : [text];
		}
		if (!isChoiceType(type) || !Array.isArray(core.members)) return null;
		const texts = core.members.map(literalTexts);
		return texts.every((member) => member !== null) ? texts.flat() : null;
	};
	let literalDeltas = 0;
	const same = (left: Rule<P>, right: Rule<P>): boolean => {
		const x = unwrapPrec(left);
		const y = unwrapPrec(right);
		const xTexts = literalTexts(x);
		const yTexts = literalTexts(y);
		if (xTexts !== null && yTexts !== null) {
			if (xTexts.length !== yTexts.length || xTexts.some((text, i) => text !== yTexts[i])) literalDeltas++;
			return true;
		}
		const tx = (x as { type?: string }).type;
		const ty = (y as { type?: string }).type;
		if (tx !== ty || typeof tx !== 'string') return false;
		if (isSymbolType(tx)) return (x as { name?: string }).name === (y as { name?: string }).name;
		if (isFieldType(tx)) {
			return (
				(x as { name?: string }).name === (y as { name?: string }).name &&
				same((x as unknown as { content: Rule<P> }).content, (y as unknown as { content: Rule<P> }).content)
			);
		}
		const mx = (x as unknown as { members?: Rule<P>[] }).members;
		const my = (y as unknown as { members?: Rule<P>[] }).members;
		if (Array.isArray(mx) || Array.isArray(my)) {
			if (!Array.isArray(mx) || !Array.isArray(my) || mx.length !== my.length) return false;
			return mx.every((m, i) => same(m, my[i]!));
		}
		const cx = (x as { content?: Rule<P> }).content;
		const cy = (y as { content?: Rule<P> }).content;
		if (cx !== undefined || cy !== undefined) {
			return cx !== undefined && cy !== undefined && same(cx, cy);
		}
		return JSON.stringify(x) === JSON.stringify(y);
	};
	return same(a, b) && literalDeltas === 1;
}

export interface FixedLiteralCtx {
	tokenized: boolean;
	deterministic: boolean;
	wordMatcher?: RegExp;
}

export function isFixedToken(rule: RenderRule): boolean {
	return rule.type === STRING ? rule.nonterminal !== true : rule.type === SYMBOL && rule.nonterminal === false;
}

export function collectFixedLiteral(
	rule: RenderRule,
	ctxIn: FixedLiteralCtx = { tokenized: false, deterministic: false }
): string | undefined {
	if (rule.nonterminal || isRepeatedMultiplicity(rule.multiplicity)) return undefined;
	if (rule.multiplicity === 'optional' && ctxIn.deterministic) return undefined;
	const ctx = rule.tokenized ? { ...ctxIn, tokenized: true } : ctxIn;
	switch (rule.type) {
		case STRING:
			return rule.value || undefined;
		case CHOICE: {
			if (rule.members.length === 0) return undefined;
			let found: string | undefined;
			for (const m of rule.members) {
				if (isBlank(m)) {
					if (ctx.deterministic) return undefined;
					continue;
				}
				const v = collectFixedLiteral(m, ctx);
				if (v === undefined) return undefined;
				if (found === undefined) found = v;
				else if (found !== v) return undefined;
			}
			return found;
		}
		case SEQ: {
			if (rule.members.length === 0) return undefined;
			const nonBlanks = rule.members.filter((m) => !isBlank(m));
			const [only] = nonBlanks;
			if (nonBlanks.length === 1 && only) return collectFixedLiteral(only, ctx);
			const parts: string[] = [];
			for (const m of nonBlanks) {
				const v = collectFixedLiteral(m, { ...ctx, deterministic: true });
				if (v === undefined) return undefined;
				parts.push(v);
			}
			if (parts.length === 0) return undefined;
			const isWord = wordCharClass(ctx.wordMatcher);
			let out = '';
			for (const part of parts) {
				if (part === '') continue;
				if (out !== '' && !ctx.tokenized && isWord(out.slice(-1)) && isWord(part.slice(0, 1))) out += ' ';
				out += part;
			}
			return out || undefined;
		}
		case PATTERN:
			return patternLiteral(rule.value);
		default:
			return undefined;
	}
}

const DELETE_CODE = 0x7f;
const SPACE_CODE = 0x20;

function escapeControlChars(text: string): string {
	let out = '';
	for (let i = 0; i < text.length; i += 1) {
		const char = text[i]!;
		const code = char.charCodeAt(0);
		out += code < SPACE_CODE || code === DELETE_CODE ? escapeControlChar(char, text[i + 1]) : char;
	}
	return out;
}

const LETTER_ESCAPES: Readonly<Record<string, string>> = {
	'\n': '\\n',
	'\r': '\\r',
	'\t': '\\t',
	'\v': '\\v',
	'\f': '\\f'
};

function escapeControlChar(char: string, next: string | undefined): string {
	const letter = LETTER_ESCAPES[char];
	if (letter !== undefined) return letter;
	if (char === '\0' && (next === undefined || !/[0-9]/.test(next))) return '\\0';
	return `\\x${char.charCodeAt(0).toString(16).padStart(2, '0')}`;
}

const REGEX_SYNTAX_CHARS = /[.*+?^${}()|[\]\\]/g;

export function composeTokenText(
	rule: Rule<'link'> | Rule<'evaluate'>,
	lookup?: (name: string) => Rule<'link'> | Rule<'evaluate'> | undefined,
	seen: ReadonlySet<string> = new Set()
): string | undefined {
	const compose = (inner: Rule<'link'> | Rule<'evaluate'>): string | undefined => composeTokenText(inner, lookup, seen);
	switch (rule.type) {
		case STRING:
			return escapeControlChars(rule.value.replace(REGEX_SYNTAX_CHARS, '\\$&'));
		case PATTERN:
			return rule.value === '' ? undefined : `(?:${rule.value})`;
		case SEQ: {
			const parts: string[] = [];
			for (const member of rule.members) {
				const part = compose(member);
				if (part === undefined) return undefined;
				parts.push(part);
			}
			return parts.join('');
		}
		case CHOICE: {
			const arms: string[] = [];
			let blank = false;
			for (const member of rule.members) {
				if (isBlank(member)) {
					blank = true;
					continue;
				}
				const arm = compose(member);
				if (arm === undefined) return undefined;
				arms.push(arm);
			}
			if (arms.length === 0) return undefined;
			return `(?:${arms.join('|')})${blank ? '?' : ''}`;
		}
		case OPTIONAL: {
			const inner = compose(rule.content);
			return inner === undefined ? undefined : `(?:${inner})?`;
		}
		case REPEAT: {
			const inner = compose(rule.content);
			return inner === undefined ? undefined : unboundedLoop(inner, '*');
		}
		case REPEAT1: {
			const inner = compose(rule.content);
			return inner === undefined ? undefined : unboundedLoop(inner, '+');
		}
		case TOKEN:
		case FIELD:
		case ALIAS:
			return compose(rule.content);
		case SYMBOL: {
			const target = lookup?.(rule.name);
			if (target === undefined || seen.has(rule.name)) return undefined;
			return composeTokenText(target, lookup, new Set([...seen, rule.name]));
		}
		default:
			return undefined;
	}
}

