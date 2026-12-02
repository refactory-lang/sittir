import { isChoiceType, isPrecWrapper, isRepeatType, isSeqType, isTokenWrapperType, type RuntimeRule } from '../../types/runtime-shapes.ts';
import type { RuleAnnotations } from '../../types/rule.ts';
import { emptyChoicesAt, withEmptyChoices, withoutEmptyChoices } from '../annotations.ts';
import { droppedEmptyChoices, isBlank, isBlankArm, isEmptyChoice, matchesEmpty, optionalContentOf, peelPrecs } from '../rule-patterns.ts';

export type TokenChoiceClass = 'presence' | 'spelling' | 'forms';

type Typed = { type?: string; members?: RuntimeRule[]; content?: RuntimeRule; value?: unknown };

const typeOf = (rule: RuntimeRule): string => (rule as Typed).type ?? '';
const membersOf = (rule: RuntimeRule): RuntimeRule[] => (rule as Typed).members ?? [];
const contentOf = (rule: RuntimeRule): RuntimeRule => (rule as Typed).content!;
const rebuilt = (rule: RuntimeRule, patch: Partial<Typed>): RuntimeRule => ({ ...rule, ...patch });
const isString = (rule: RuntimeRule): boolean => typeOf(rule) === 'STRING';

export function isTokenWrapper(rule: RuntimeRule): boolean {
	return isTokenWrapperType(typeOf(rule));
}

export function classifyTokenChoice(choice: RuntimeRule): TokenChoiceClass {
	const arms = membersOf(choice);
	if (arms.some(isBlank)) return 'presence';
	if (arms.every(isString)) return 'spelling';
	return 'forms';
}

type Site = { readonly path: readonly number[]; readonly class: TokenChoiceClass; readonly arms: readonly RuntimeRule[]; readonly erased: readonly string[] };

type Steps = { readonly up: Steps; readonly step: string } | null;

interface ArmAt {
	readonly arm: RuntimeRule;
	readonly at: Steps;
}

const membersAt = (choice: RuntimeRule, at: Steps): ArmAt[] => membersOf(choice).map((arm, i) => ({ arm, at: stepped(at, `members.${i}`) }));

function formArmsOf(arms: readonly ArmAt[]): { readonly arms: RuntimeRule[]; readonly erased: string[] } {
	const erased: string[] = [];
	const flat = arms.flatMap(({ arm, at }) => {
		if (!isChoiceType(typeOf(arm)) || classifyTokenChoice(arm) !== 'forms') return [arm];
		const inner = formArmsOf(membersAt(arm, at));
		erased.push(...emptyChoicesAt(arm, pathOf(at)), ...inner.erased);
		return inner.arms;
	});
	return { arms: flat, erased };
}

const stepped = (up: Steps, step: string): Steps => ({ up, step });

function pathOf(steps: Steps): string {
	const out: string[] = [];
	for (let at = steps; at !== null; at = at.up) out.unshift(at.step);
	return out.join('/');
}

function erasedAt(choice: RuntimeRule, at: Steps): string[] {
	return [...droppedEmptyChoices(choice).map((i) => pathOf(stepped(at, `members.${i}`))), ...emptyChoicesAt(choice, pathOf(at))];
}

function stepInto(holder: RuntimeRule, content: RuntimeRule): string | undefined {
	if (!Array.isArray((holder as Typed).members)) return 'content';
	const index = membersOf(holder).indexOf(content);
	return index < 0 ? undefined : `members.${index}`;
}

export type SitePaths = readonly (readonly number[])[];

export interface AuthoredSitePaths {
	readonly fielded: SitePaths;
	readonly variants: SitePaths;
}

const NO_SITES: AuthoredSitePaths = { fielded: [], variants: [] };

const isFieldedAt = (fielded: SitePaths, path: readonly number[]): boolean =>
	fielded.some((site) => site.length === path.length && site.every((index, i) => index === path[i]));

const contentIndex = (holder: RuntimeRule, content: RuntimeRule): number =>
	Array.isArray((holder as Typed).members) ? membersOf(holder).indexOf(content) : 0;

function innerOptionalContentOf(
	rule: RuntimeRule,
	path: readonly number[],
	steps: Steps,
	fielded: SitePaths
): { readonly content: RuntimeRule; readonly erased: readonly string[]; readonly consumed: () => { readonly arms: RuntimeRule[]; readonly erased: string[] } } | undefined {
	let content = optionalContentOf(rule);
	if (content === undefined) return undefined;
	const erased = erasedAt(rule, steps);
	let holder = rule;
	let at = path;
	let held = steps;
	for (let inner = optionalContentOf(content); inner !== undefined; inner = optionalContentOf(content)) {
		const contentAt = [...at, contentIndex(holder, content)];
		if (isFieldedAt(fielded, contentAt) || isFieldedAt(fielded, [...contentAt, contentIndex(content, inner)])) break;
		const step = stepInto(holder, content);
		held = step === undefined ? held : stepped(held, step);
		if (step !== undefined) erased.push(...erasedAt(content, held));
		holder = content;
		at = contentAt;
		content = inner;
	}
	const step = stepInto(holder, content);
	const consumed = (): { readonly arms: RuntimeRule[]; readonly erased: string[] } => {
		if (step !== undefined) return formArmsOf([{ arm: content, at: stepped(held, step) }]);
		return formArmsOf(membersOf(content).map((arm) => ({ arm, at: stepped(held, `members.${membersOf(holder).indexOf(arm)}`) })));
	};
	return { content, erased, consumed };
}

function outermostChoices(rule: RuntimeRule, path: readonly number[], at: readonly number[], steps: Steps, fielded: SitePaths): Site[] {
	const t = typeOf(rule);
	if (t === 'FIELD' || isRepeatType(t)) return [];
	const optional = innerOptionalContentOf(rule, at, steps, fielded);
	if ((optional !== undefined || isChoiceType(t)) && isFieldedAt(fielded, at)) return [];
	if (optional !== undefined) {
		const { content, erased, consumed } = optional;
		if (!isChoiceType(typeOf(content)) || classifyTokenChoice(content) !== 'forms') return [{ path, class: 'presence', arms: [content, BLANK], erased }];
		const forms = consumed();
		return [{ path, class: 'forms', arms: [...forms.arms, BLANK], erased: [...erased, ...forms.erased] }];
	}
	if (isChoiceType(t)) {
		const kind = classifyTokenChoice(rule);
		const erased = [
			...(kind === 'presence' ? membersOf(rule).flatMap((member, i) => (isEmptyChoice(member) ? [pathOf(stepped(steps, `members.${i}`))] : [])) : []),
			...emptyChoicesAt(rule, pathOf(steps))
		];
		const forms = formArmsOf(membersAt(rule, steps));
		return [{ path, class: kind, arms: forms.arms, erased: [...erased, ...forms.erased] }];
	}
	if (isSeqType(t)) return membersOf(rule).flatMap((member, i) => outermostChoices(member, [...path, i], [...at, i], stepped(steps, `members.${i}`), fielded));
	if (contentOf(rule) !== undefined)
		return outermostChoices(contentOf(rule), [...path, 0], isPrecWrapper(rule as { type: string }) ? at : [...at, 0], stepped(steps, 'content'), fielded);
	return [];
}

export function splitsIntoForms(rule: RuntimeRule): boolean {
	const { core } = peelPrecs(rule);
	return isTokenWrapper(core) && outermostChoices(contentOf(core), [], [], null, []).some((choice) => choice.class === 'forms');
}

function presenceSite(choices: readonly Site[], kind: string): Site {
	const presence = choices.filter((choice) => choice.class === 'presence');
	const [only, ...others] = presence;
	if (only !== undefined && others.length === 0) return only;
	const found =
		presence.length === 0
			? 'no unfielded presence choice'
			: `${presence.length} unfielded presence choices, at ${presence.map((choice) => choice.path.join('/') || '(body)').join(', ')} in its token body`;
	throw new Error(`token forms: authored variants name the arms of '${kind}', which has no form alternation to split and ${found}`);
}

function replaceAt(rule: RuntimeRule, path: readonly number[], arm: RuntimeRule): RuntimeRule {
	if (path.length === 0) return arm;
	const [head, ...rest] = path;
	if (Array.isArray((rule as Typed).members)) {
		const members = membersOf(rule).map((m, i) => (i === head ? replaceAt(m, rest, arm) : m));
		return rebuilt(rule, { members });
	}
	return rebuilt(rule, { content: replaceAt(contentOf(rule), rest, arm) });
}

const BLANK = { type: 'BLANK' } as unknown as RuntimeRule;
const EMPTY_SEQ = { type: 'SEQ', members: [] } as unknown as RuntimeRule;

function dropAt(rule: RuntimeRule, path: readonly number[]): RuntimeRule {
	if (path.length === 0) return EMPTY_SEQ;
	const [head, ...rest] = path;
	if (Array.isArray((rule as Typed).members)) {
		if (rest.length === 0) return rebuilt(rule, { members: membersOf(rule).filter((_, i) => i !== head) });
		return rebuilt(rule, { members: membersOf(rule).map((m, i) => (i === head ? dropAt(m, rest) : m)) });
	}
	return rebuilt(rule, { content: dropAt(contentOf(rule), rest) });
}

function tokenOverArms(precs: readonly RuntimeRule[], core: RuntimeRule, arms: readonly RuntimeRule[], erased: readonly string[]): RuntimeRule {
	let out = withEmptyChoices({ type: 'CHOICE', members: arms.map((arm) => ({ ...core, content: arm })) } as unknown as RuntimeRule, erased);
	for (let i = precs.length - 1; i >= 0; i--) out = { ...precs[i]!, content: out } as unknown as RuntimeRule;
	return out;
}

export function distributeLeafEnum(rule: RuntimeRule): RuntimeRule {
	const { precs, core } = peelPrecs(rule);
	if (!isTokenWrapper(core)) return rule;
	const body = contentOf(core);
	if (!isChoiceType(typeOf(body)) || classifyTokenChoice(body) !== 'spelling') return rule;
	return tokenOverArms(precs, core, membersOf(body), emptyChoicesAt(body, ''));
}

export function factorSharedOptional(rule: RuntimeRule): RuntimeRule {
	const typed = rule as Typed;
	let out = rule;
	if (Array.isArray(typed.members)) {
		const members = typed.members.map(factorSharedOptional);
		if (members.some((member, i) => member !== typed.members![i])) out = rebuilt(rule, { members });
	} else if (typed.content !== undefined) {
		const content = factorSharedOptional(typed.content);
		if (content !== typed.content) out = rebuilt(rule, { content });
	}
	const erased: string[] = [];
	return withEmptyChoices(
		factorChoiceRoot(out, (i) => stepped(null, `members.${i}`), (path) => erased.push(path)),
		erased
	);
}

function factorChoiceRoot(rule: RuntimeRule, memberAt: (index: number) => Steps | undefined, onErase: (path: string) => void): RuntimeRule {
	if (!isChoiceType(typeOf(rule))) return rule;
	const members = membersOf(rule);
	const kept = members.flatMap((member, i) => (isBlankArm(member) ? [] : [i]));
	if (kept.length < members.length) {
		if (kept.length < 2) return rule;
		const content = { type: 'CHOICE', members: kept.map((i) => members[i]!) } as unknown as RuntimeRule;
		const factored = factorChoiceRoot(content, (k) => memberAt(kept[k]!), onErase);
		return factored === content ? rule : rebuilt(rule, { members: [factored, BLANK] });
	}
	const contents = members.map((member) => optionalContentOf(member));
	if (members.length < 2 || contents.some((content) => content === undefined)) return rule;
	members.forEach((member, i) => {
		const at = memberAt(i);
		if (at !== undefined) for (const path of erasedAt(member, at)) onErase(path);
	});
	const contentAt = (k: number): Steps | undefined => {
		const at = memberAt(k);
		const step = stepInto(members[k]!, contents[k]!);
		return at === undefined || step === undefined ? undefined : stepped(at, step);
	};
	return rebuilt(rule, { members: [factorChoiceRoot({ type: 'CHOICE', members: contents } as unknown as RuntimeRule, contentAt, onErase), BLANK] });
}

export const canonicalRuleText = (rule: RuntimeRule): string =>
	JSON.stringify(rule, (key, value: unknown) =>
		key === 'id' || key === 'metadata' ? undefined : key === 'annotations' ? withoutEmptyChoices(value as RuleAnnotations | undefined) : value
	);

const underWrapper = (fielded: SitePaths): SitePaths => fielded.flatMap((site) => (site[0] === 0 ? [site.slice(1)] : []));

export function distributeTokenForms(rule: RuntimeRule, kind: string, sites: AuthoredSitePaths = NO_SITES): RuntimeRule {
	const { precs: precStack, core } = peelPrecs(rule);
	if (!isTokenWrapper(core)) return rule;
	const armed = sites.variants.some((site) => site.length === 1);
	const fielded = armed ? [] : underWrapper(sites.fielded);
	const body = contentOf(core);
	const choices = outermostChoices(body, [], [], stepped(precStack.reduce<Steps>((at) => stepped(at, 'content'), null), 'content'), fielded);
	const site = choices.find((choice) => choice.class === 'forms') ?? (armed ? presenceSite(choices, kind) : undefined);
	if (site === undefined) return rule;
	const arms = site.arms.map((arm) => (isBlank(arm) ? dropAt(body, site.path) : replaceAt(body, site.path, arm)));
	const empty = arms.findIndex(matchesEmpty);
	if (empty >= 0) throw new Error(`token forms: arm ${empty} of '${kind}' matches the empty string`);
	const seen = new Map<string, number>();
	arms.forEach((arm, i) => {
		const key = canonicalRuleText(arm);
		const prior = seen.get(key);
		if (prior !== undefined) throw new Error(`token forms: arms ${prior} and ${i} of '${kind}' are identical`);
		seen.set(key, i);
	});
	return tokenOverArms(precStack, core, arms, site.erased);
}
