import type { RenderAsAliasProblemKind } from '../../dsl/wire/render-as-visibility.ts';
import type { GrammarDiagnostic } from '@sittir/model/diagnostics';
import {
	WITNESSED_CAUSES,
	type DeclaredCause,
	type MisreadWitness,
	type OtherKindWitness,
	type RuleCause,
	type RuleCauseDeclaration,
	type SemanticGapWitness,
	type WitnessFormItem,
	type Witnesses
} from '../../dsl/primitives/rule-cause.ts';
import type { Rule } from '@sittir/model/rule';
import { copyBaseOf } from '../../dsl/automatic-variants.ts';
import { nodelessNamesOf, ruleChildren, ruleListParts } from '../../dsl/rule-patterns.ts';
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
	TOKEN
} from '@sittir/model/rule-types';
import { assertNever } from '../../polymorph-variant.ts';
import { patternAccepts } from '../../types/runtime-shapes.ts';
import { dynamicPrecedenceBySource, type SourceDynamicPrecedence } from '../../dsl/wire/derivation-records.ts';
import { matchesWordShape } from '../../util/word-matcher.ts';
import type { RawGrammar, ReservedWordsets } from '../types.ts';
import { reservedWordset } from '../../dsl/symbol-table.ts';
import { GLOBAL_WORDSET } from '../model/reserved-wordsets.ts';
import type { StageDiagnosis } from '../stage.ts';
import type { WhitespaceCollision } from '../../dsl/whitespace.ts';

export const PROVOKING_CODES: Readonly<Record<RuleCause, readonly string[]>> = {
	'alias-shape': [
		'alias-distributed',
		'display-union-mixed',
		'unclassifiable-shape',
		'union-slot-routed',
		'union-slot-routed-repeated',
		'union-slot-mixed-row',
		'multi-slot-nested-seq',
		'hidden-terminal-nonliteral'
	],
	'accepts-other-kind': [],
	'semantic-gap': [],
	'rejects-valid-syntax': [],
	'misreads-valid-syntax': [],
	'accepts-invalid-syntax': [],
	'ruled-narrowing': []
};

type GrammarRules = Readonly<Record<string, Rule<'evaluate'>>>;

interface WordGrammar {
	readonly rules: GrammarRules;
	readonly word?: string | null;
	readonly wordMatcher: RegExp | undefined;
	readonly reserved?: ReservedWordsets;
}

interface UpstreamGrammar extends WordGrammar {
	readonly supertypes?: unknown;
	readonly inline?: unknown;
}

interface Derivation {
	readonly rules: GrammarRules;
	readonly expands: (name: string) => boolean;
	readonly word: string | undefined;
	readonly wordMatcher: RegExp | undefined;
	readonly reserved: ReadonlyMap<string, ReadonlySet<string>>;
}

type Section = 'rules' | 'reserved';

const ANY_PROVOKING: ReadonlySet<string> = new Set(Object.values(PROVOKING_CODES).flat());

const WHITESPACE_COLLISION_MESSAGES: Readonly<Record<WhitespaceCollision['site'], (name: string) => string>> = {
	renderAs: (name) =>
		`renderAs: '${name}' is a whitespace member enrich mints from the grammar's extras. Delete the entry`,
	upstream: (name) =>
		`upstream: the grammar defines '${name}', which enrich mints from the grammar's extras with a different definition. The minted one replaces it`
};

const RENDER_AS_ALIAS_MESSAGES: Readonly<Record<RenderAsAliasProblemKind, (name: string) => string>> = {
	anonymous: (name) => `renderAs: '${name}' is aliased to a string. An entry's alias must be named: alias(body, $.name)`,
	'upstream-aliased': (name) =>
		`renderAs: '${name}' is already aliased by the upstream grammar, whose sites stand and whose bare uses stay bare. Delete the alias from the entry`,
	visible: (name) => `renderAs: '${name}' is a visible external; it already has a node of its own name. Delete the alias from the entry`
};

export interface RuleCausesInput {
	readonly grammar: string;
	readonly raw: Pick<RawGrammar, 'ruleCauses' | 'undeclaredRules' | 'renderAs' | 'externals' | 'whitespaceCollisions' | 'visibleAs' | 'externalAliases' | 'renderAsProblems'> &
		Partial<Pick<RawGrammar, 'references' | 'stages' | 'reservedCauses' | 'undeclaredReserved' | 'derivationRecords'>>;
	readonly enriched?: StageDiagnosis;
	readonly upstream?: UpstreamGrammar;
	readonly authored?: WordGrammar;
}

export function isWitnessVerified(declaration: RuleCauseDeclaration): boolean {
	return (
		declaration.kind === 'reauthored' &&
		declaration.causes.length > 0 &&
		declaration.causes.every(({ cause }) => (WITNESSED_CAUSES as readonly RuleCause[]).includes(cause))
	);
}

export function authoredRuleNames(raw: Pick<RawGrammar, 'ruleCauses' | 'undeclaredRules'>): string[] {
	return [...Object.keys(raw.ruleCauses ?? {}), ...(raw.undeclaredRules ?? [])];
}

export interface ServingVerdict {
	readonly serves: string;
	readonly witnessed: boolean;
	readonly linked: boolean;
}

type ServingInput = Pick<RawGrammar, 'ruleCauses'> & Partial<Pick<RawGrammar, 'undeclaredRules' | 'references' | 'stages'>>;

export function servingVerdicts(raw: ServingInput): ReadonlyMap<string, ServingVerdict> {
	const causes = raw.ruleCauses ?? {};
	const serving = Object.entries(causes).flatMap(([name, declaration]) =>
		declaration.kind === 'vocabulary' && declaration.serves !== undefined ? [[name, declaration.serves] as const] : []
	);
	if (serving.length === 0) return new Map();
	const known = new Set([...authoredRuleNames({ ruleCauses: causes, undeclaredRules: raw.undeclaredRules }), ...Object.keys(raw.stages?.raw.grammar.rules ?? {})]);
	const targets = new Map<string, string[]>();
	for (const { from, to } of raw.references ?? []) targets.set(from, [...(targets.get(from) ?? []), to]);
	const reachedFrom = (name: string): ReadonlySet<string> => {
		const found = new Set<string>();
		const seen = new Set([name]);
		const pending = [name];
		for (let next = pending.pop(); next !== undefined; next = pending.pop())
			for (const to of targets.get(next) ?? []) {
				if (seen.has(to)) continue;
				seen.add(to);
				if (known.has(to)) found.add(to);
				else pending.push(to);
			}
		return found;
	};
	const linked = new Set<string>();
	for (let changed = true; changed; ) {
		changed = false;
		for (const [name, serves] of serving) {
			if (linked.has(name)) continue;
			const reached = reachedFrom(name);
			if (reached.has(serves) || [...reached].some((other) => linked.has(other) && serving.some(([helper, served]) => helper === other && served === serves))) {
				linked.add(name);
				changed = true;
			}
		}
	}
	return new Map(
		serving.map(([name, serves]) => {
			const declaration = causes[serves];
			return [name, { serves, witnessed: declaration !== undefined && isWitnessVerified(declaration), linked: linked.has(name) }] as const;
		})
	);
}

export function unverifiedRuleNames(
	raw: Pick<RawGrammar, 'ruleCauses' | 'undeclaredRules' | 'references' | 'stages' | 'splitFrom'> & Partial<Pick<RawGrammar, 'rules' | 'extras' | 'externals' | 'word'>>
): string[] {
	const causes = raw.ruleCauses ?? {};
	const authored = new Set(authoredRuleNames(raw));
	const upstream = new Set(Object.keys(raw.stages?.raw.grammar.rules ?? {}));
	const referrers = new Map<string, string[]>();
	for (const { from, to } of raw.references) referrers.set(to, [...(referrers.get(to) ?? []), from]);
	const copyBase = copyBaseOf(raw.splitFrom);
	const reachers = (name: string): string[] => {
		const found: string[] = [];
		const seen = new Set([name]);
		const pending = [name];
		for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
			for (const from of referrers.get(next) ?? []) {
				if (seen.has(from)) continue;
				seen.add(from);
				const base = authored.has(from) ? from : copyBase(from);
				if (authored.has(base) || upstream.has(base)) found.push(base);
				else pending.push(from);
			}
		}
		return found;
	};
	const roots = new Set([
		...Object.keys(raw.rules ?? {}).slice(0, 1),
		...ruleListParts(raw.extras ?? []).names,
		...ruleListParts(raw.externals ?? []).names,
		...(raw.word == null ? [] : [raw.word])
	]);
	const reachedBy = new Map(
		Object.entries(causes).flatMap(([name, declaration]) =>
			declaration.kind === 'vocabulary' && declaration.serves === undefined ? [[name, reachers(name)] as const] : []
		)
	);
	const servingVerified = new Set([...servingVerdicts(raw)].flatMap(([name, { witnessed, linked }]) => (witnessed && linked ? [name] : [])));
	const verifiedHelpers = new Set([
		...servingVerified,
		...[...reachedBy].flatMap(([name, reached]) => (roots.has(name) || reached.length === 0 ? [] : [name]))
	]);
	const isVerifiedReacher = (name: string): boolean => {
		const declaration = causes[name];
		return verifiedHelpers.has(name) || (declaration?.kind === 'reauthored' && isWitnessVerified(declaration));
	};
	for (let changed = true; changed; ) {
		changed = false;
		for (const name of verifiedHelpers)
			if (!(reachedBy.get(name) ?? []).every(isVerifiedReacher)) {
				verifiedHelpers.delete(name);
				changed = true;
			}
	}
	const isVerified = (name: string, declaration: RuleCauseDeclaration): boolean =>
		declaration.kind === 'reauthored' ? isWitnessVerified(declaration) : verifiedHelpers.has(name);
	const unverified = Object.entries(causes).filter(([name, declaration]) => !isVerified(name, declaration));
	return [...unverified.map(([name]) => name), ...(raw.undeclaredRules ?? [])].sort();
}

export function diagnoseRuleCauses(input: RuleCausesInput): GrammarDiagnostic[] {
	const { grammar, raw, enriched } = input;
	const upstreamRules = input.upstream?.rules ?? {};
	const nodeless = nodelessNamesOf(input.upstream ?? {});
	const upstream = derivationOf(input.upstream ?? { rules: upstreamRules, wordMatcher: undefined }, nodeless);
	const authoredUnder = (reserved: ReservedWordsets | undefined): Derivation =>
		derivationOf({ ...(input.authored ?? { rules: {}, wordMatcher: undefined }), reserved }, (rule) => nodeless(rule) || !Object.hasOwn(upstreamRules, rule));
	const authored = authoredUnder(input.authored?.reserved);
	const collisions = (raw.whitespaceCollisions ?? []).map(({ name, site }) =>
		blocking(grammar, 'whitespace-mint-collision', name, WHITESPACE_COLLISION_MESSAGES[site](name))
	);
	const aliases = [
		...(raw.externalAliases ?? []).map(({ rule, external, name }) =>
			blocking(
				grammar,
				'external-alias-outside-render-as',
				external,
				`rules: '${rule}' aliases the external '${external}' as '${name}'. An external is made visible only by renderAs: ${external}: alias(body, $.${name})`
			)
		),
		...(raw.renderAsProblems ?? []).map(({ external, problem }) =>
			blocking(grammar, 'render-as-alias-invalid', external, RENDER_AS_ALIAS_MESSAGES[problem](external))
		)
	];
	if (enriched === undefined) return [...collisions, ...aliases];
	const out: GrammarDiagnostic[] = [
		...collisions,
		...aliases,
		...(raw.undeclaredRules ?? []).map((name) =>
			blocking(
				grammar,
				'rule-cause-missing',
				name,
				`rules: '${name}' has a bare body. Declare it with reauthored(cause, body) when it replaces the upstream rule of that name, or vocabulary(body) when sittir adds it`
			)
		)
	];
	const externals = new Set(ruleListParts(raw.externals).names);
	for (const name of Object.keys(raw.renderAs ?? {})) {
		if (Object.hasOwn(raw.visibleAs ?? {}, name)) continue;
		if (externals.has(name)) continue;
		out.push(
			blocking(
				grammar,
				'render-only-not-external',
				name,
				`renderAs: '${name}' is not an external of the grammar. A parser rule renders from its own body; delete the entry, or re-author the rule in rules: with reauthored(cause, body)`
			)
		);
	}
	const precedence = raw.derivationRecords === undefined ? undefined : dynamicPrecedenceBySource(raw.derivationRecords);
	for (const [name, declaration] of Object.entries(raw.ruleCauses ?? {})) {
		const diagnostics =
			declaration.kind === 'vocabulary'
				? [judgeVocabulary(grammar, name, enriched)]
				: declaration.causes.length === 0
					? [
							blocking(
								grammar,
								'rule-cause-missing',
								name,
								`rules: '${name}' is declared reauthored with no cause. Declare at least one: reauthored(cause, body), or reauthored([[cause, witnesses], …], body)`
							)
						]
					: declaration.causes.map((declared) => judgeReauthored(grammar, enriched, name, declared, upstream, authored, precedence));
		for (const diagnostic of diagnostics) if (diagnostic !== undefined) out.push(diagnostic);
	}
	for (const name of raw.undeclaredReserved ?? []) {
		if (restatesUpstreamSet(authored.reserved.get(name), upstream.reserved.get(name))) continue;
		out.push(
			blocking(
				grammar,
				'rule-cause-missing',
				name,
				`reserved: '${name}' has a bare list that differs from upstream's. A reserved set that narrows what the word reads is declared with reauthored('accepts-invalid-syntax', witnesses, list)`
			)
		);
	}
	for (const [name, declaration] of Object.entries(raw.reservedCauses ?? {})) {
		const others = input.upstream?.reserved ?? {};
		const set = input.authored?.reserved?.[name];
		const under = authoredUnder(set === undefined ? others : { ...others, [name]: set });
		for (const diagnostic of judgeReservedSet(grammar, name, declaration, upstream, under, authoredUnder(others))) if (diagnostic !== undefined) out.push(diagnostic);
	}
	for (const [name, { serves, witnessed, linked }] of servingVerdicts(raw)) {
		if (!witnessed)
			out.push(
				blocking(
					grammar,
					'vocabulary-serves-unwitnessed',
					name,
					`rules: '${name}' serves '${serves}', which is not a reauthored rule every cause of which is witnessed. A helper is explained only by the witnessed reauthoring it serves`,
					{ serves }
				)
			);
		if (!linked)
			out.push(
				blocking(
					grammar,
					'vocabulary-serves-unrelated',
					name,
					`rules: '${name}' serves '${serves}', but its body references neither '${serves}' nor another helper that serves it`,
					{ serves }
				)
			);
	}
	return out;
}

function restatesUpstreamSet(authored: ReadonlySet<string> | undefined, upstream: ReadonlySet<string> | undefined): boolean {
	const words = authored ?? new Set<string>();
	if (upstream === undefined) return words.size === 0;
	return words.size === upstream.size && [...words].every((word) => upstream.has(word));
}

function judgeVocabulary(grammar: string, name: string, enriched: StageDiagnosis): GrammarDiagnostic | undefined {
	if (!enriched.ruleNames.has(name)) return undefined;
	return blocking(
		grammar,
		'vocabulary-replaces-upstream',
		name,
		`rules: '${name}' is declared vocabulary but replaces the upstream rule of that name. Declare it with reauthored(cause, body)`
	);
}

function derivationOf(grammar: WordGrammar, expands: (name: string) => boolean): Derivation {
	const literals = Object.entries(grammar.rules).flatMap(([kind, body]) => (body.type === STRING ? [{ kind, literalText: body.value }] : []));
	return {
		rules: grammar.rules,
		expands,
		word: grammar.word ?? undefined,
		wordMatcher: grammar.wordMatcher,
		reserved: new Map(Object.keys(grammar.reserved ?? {}).map((wordset) => [wordset, new Set(reservedWordset(grammar.reserved, wordset, literals).words)]))
	};
}

function derivesForm({ rules, expands, word, wordMatcher, reserved }: Derivation, kind: string, form: readonly WitnessFormItem[]): boolean {
	const reached = new Map<string, Set<number>>();
	let visited = new Set<string>();
	let grew = false;
	const symbolEnds = (name: string, at: number, wordset: string, expanded: boolean): number[] => {
		const item = form[at];
		if (name === word && typeof item === 'string') return reserved.get(wordset)?.has(item) !== true && matchesWordShape(item, wordMatcher) ? [at + 1] : [];
		const body = expanded ? rules[name] : undefined;
		if (body === undefined) return [];
		const key = `${name}@${at}`;
		const known = reached.get(key) ?? new Set<number>();
		reached.set(key, known);
		if (visited.has(key)) return [...known];
		visited.add(key);
		for (const end of ends(body, at, GLOBAL_WORDSET)) {
			if (known.has(end)) continue;
			known.add(end);
			grew = true;
		}
		return [...known];
	};
	const ends = (node: Rule<'evaluate'>, at: number, inherited: string): number[] => {
		const item = form[at];
		const wordset = node.reservedWordsets?.[0] ?? inherited;
		switch (node.type) {
			case STRING:
				return item === node.value ? [at + 1] : [];
			case SYMBOL:
				return typeof item === 'object' && item.symbol === node.name ? [at + 1] : symbolEnds(node.name, at, wordset, expands(node.name));
			case SEQ:
				return node.members.reduce<number[]>(
					(starts, member) => [...new Set(starts.flatMap((start) => ends(member, start, wordset)))],
					[at]
				);
			case CHOICE:
				return [...new Set(node.members.flatMap((member) => ends(member, at, wordset)))];
			case OPTIONAL:
				return [...new Set([at, ...ends(node.content, at, wordset)])];
			case REPEAT:
			case REPEAT1: {
				const seen = new Set<number>(node.type === REPEAT ? [at] : []);
				let frontier = [at];
				while (frontier.length > 0) {
					frontier = [...new Set(frontier.flatMap((start) => ends(node.content, start, wordset)))].filter(
						(end) => !seen.has(end)
					);
					for (const end of frontier) seen.add(end);
				}
				return [...seen];
			}
			case FIELD:
			case ALIAS:
			case TOKEN:
			case IMMEDIATE_TOKEN:
			case 'PREC':
			case 'PREC_LEFT':
			case 'PREC_RIGHT':
			case 'PREC_DYNAMIC':
				return ends(node.content, at, wordset);
			case 'RESERVED':
				return ends(node.content, at, node.context_name);
			case EOF:
			case 'BLANK':
				return [at];
			case PATTERN:
				return typeof item === 'string' && patternAccepts(node.value, item) ? [at + 1] : [];
			case SUPERTYPE:
			case INDENT:
			case DEDENT:
			case NEWLINE:
				return [];
			default:
				return assertNever(node);
		}
	};
	let result: number[];
	do {
		grew = false;
		visited = new Set();
		result = symbolEnds(kind, 0, GLOBAL_WORDSET, true);
	} while (grew);
	return result.includes(form.length);
}

const RULE_FACTS = ['value', 'name', 'named', 'context_name', 'flags', 'reservedWordsets'] as const;

function sameRuleBeneath(a: Rule<'evaluate'>, b: Rule<'evaluate'>, peeled: (rule: Rule<'evaluate'>) => boolean): boolean {
	const beneath = (rule: Rule<'evaluate'>): Rule<'evaluate'> => (peeled(rule) ? beneath((rule as { readonly content: Rule<'evaluate'> }).content) : rule);
	const [x, y] = [beneath(a), beneath(b)];
	const fact = (rule: Rule<'evaluate'>, key: (typeof RULE_FACTS)[number]): unknown => {
		const value = (rule as unknown as Readonly<Record<string, unknown>>)[key];
		return Array.isArray(value) ? value.join() : value;
	};
	if (x.type !== y.type || RULE_FACTS.some((key) => fact(x, key) !== fact(y, key))) return false;
	const [xs, ys] = [ruleChildren(x), ruleChildren(y)];
	return xs.length === ys.length && xs.every((child, at) => sameRuleBeneath(child, ys[at]!, peeled));
}

function changesOnlyPrecedence(upstream: Rule<'evaluate'> | undefined, authored: Rule<'evaluate'> | undefined, precedence: SourceDynamicPrecedence | undefined): boolean {
	if (upstream === undefined || authored === undefined || precedence === undefined) return false;
	return precedence.upstream.join() !== precedence.landed.join() && sameRuleBeneath(upstream, authored, (rule) => rule.type === FIELD);
}

interface WitnessVerdict {
	readonly code: string;
	readonly reason: string;
}

function judgeWitnesses<W extends OtherKindWitness>(
	grammar: string,
	section: Section,
	name: string,
	cause: RuleCause,
	witnesses: Witnesses<W> | undefined,
	requirement: string,
	judge: (witness: W) => string | WitnessVerdict | undefined
): GrammarDiagnostic | undefined {
	const mismatch = (reason: string, witness?: W, code = 'rule-cause-mismatch'): GrammarDiagnostic =>
		blocking(
			grammar,
			code,
			name,
			`${section}: '${name}' is declared reauthored('${cause}') but ${reason}. ${requirement}`,
			{ cause, ...(witness === undefined ? {} : { witness }) }
		);
	if (witnesses === undefined || witnesses.length === 0) return mismatch('declares no witness');
	for (const [index, witness] of witnesses.entries()) {
		const verdict = judge(witness);
		if (verdict === undefined) continue;
		const { code, reason } = typeof verdict === 'string' ? { code: undefined, reason: verdict } : verdict;
		return mismatch(`for witness ${index} ('${witness.text}'), ${reason}`, witness, code);
	}
	return undefined;
}

function judgeOtherKindWitnesses(
	grammar: string,
	name: string,
	witnesses: Witnesses<OtherKindWitness> | undefined,
	upstream: Derivation,
	cause: 'accepts-other-kind' | 'semantic-gap'
): GrammarDiagnostic | undefined {
	return judgeWitnesses(
		grammar,
		'rules',
		name,
		cause,
		witnesses,
		'The upstream rules named by the witness must derive its form',
		(witness) => {
			if (cause === 'semantic-gap') {
				if (witness.kind !== name) return 'the witness kind must name the unchanged upstream parser kind';
				const { meaning } = witness as Partial<SemanticGapWitness>;
				if (typeof meaning !== 'string' || meaning.trim().length === 0) return 'it declares no language meaning';
			}
			for (const rule of new Set([name, witness.kind])) {
				if (upstream.rules[rule] === undefined) return `upstream declares no rule '${rule}'`;
				if (!derivesForm(upstream, rule, witness.form)) return `upstream '${rule}' does not derive the witness form`;
			}
			return undefined;
		}
	);
}

function judgeValidSyntaxWitnesses(
	grammar: string,
	name: string,
	cause: 'rejects-valid-syntax' | 'misreads-valid-syntax',
	witnesses: Witnesses<OtherKindWitness> | undefined,
	upstream: Derivation,
	authored: Derivation,
	precedence: ReadonlyMap<string, SourceDynamicPrecedence> | undefined
): GrammarDiagnostic | undefined {
	const precedenceOnly = cause === 'rejects-valid-syntax' && changesOnlyPrecedence(upstream.rules[name], authored.rules[name], precedence?.get(name));
	return judgeWitnesses(
		grammar,
		'rules',
		name,
		cause,
		witnesses,
		cause === 'rejects-valid-syntax'
			? 'The witness must be a form the upstream rule does not derive, unless it is a form of the reauthored rule and the reauthored body changes only its precedence'
			: 'The witness must name the rule it is read as by upstream, another rule upstream declares',
		(witness) => {
			if (upstream.rules[witness.kind] === undefined) return `upstream declares no rule '${witness.kind}'`;
			if (cause === 'rejects-valid-syntax')
				return !(precedenceOnly && witness.kind === name) && derivesForm(upstream, witness.kind, witness.form)
					? { code: 'rule-cause-witness-derived', reason: `upstream '${witness.kind}' already derives the witness form` }
					: undefined;
			const { read } = witness as Partial<MisreadWitness>;
			if (typeof read !== 'string' || read.length === 0) return 'it names no kind upstream reads it as';
			if (read === witness.kind) return `it names '${read}', the witness kind, as what upstream reads it as`;
			if (upstream.rules[read] === undefined) return `upstream declares no rule '${read}'`;
			return undefined;
		}
	);
}

const NARROWING_JUSTIFICATIONS = {
	'accepts-invalid-syntax': { key: 'production', missing: 'it cites no excluding production', inWords: false },
	'ruled-narrowing': { key: 'ruling', missing: 'it states no ruling', inWords: true }
} as const;

const PLANNING_REFERENCE = /#\d+|\b(?:PR|pull[\s-]+request|ADR|spec(?:ification)?|plan|task)s?(?:\s+(?:no\.?|number))?[\s#:-]*\d+/i;

const REQUIREMENT_ID = /\bR\d+\b/;

const WORD = /\p{L}{2,}/u;

const CODE_SPAN = /`[^`]*`/g;

function statesInWords(text: string): boolean {
	const prose = text.replace(CODE_SPAN, ' ');
	return !PLANNING_REFERENCE.test(text) && WORD.test(prose) && !REQUIREMENT_ID.test(prose);
}

type NarrowingCause = keyof typeof NARROWING_JUSTIFICATIONS;

function isNarrowing(cause: RuleCause): cause is NarrowingCause {
	return Object.hasOwn(NARROWING_JUSTIFICATIONS, cause);
}

function judgeNarrowingWitnesses(
	grammar: string,
	section: Section,
	name: string,
	cause: NarrowingCause,
	witnesses: Witnesses<OtherKindWitness> | undefined,
	upstream: Derivation,
	authored: Derivation,
	withoutSet?: Derivation
): GrammarDiagnostic | undefined {
	const { key, missing, inWords } = NARROWING_JUSTIFICATIONS[cause];
	return judgeWitnesses(
		grammar,
		section,
		name,
		cause,
		witnesses,
		'The witness must be a form upstream derives and the authored rule does not',
		(witness) => {
			const justification: unknown = Reflect.get(witness, key);
			if (typeof justification !== 'string' || justification.trim().length === 0) return missing;
			if (inWords && !statesInWords(justification))
				return `its ${key} cites a PR, spec or task number or holds no word, where it must state the constraint in words (quote syntax in backticks)`;
			if (upstream.rules[witness.kind] === undefined) return `upstream declares no rule '${witness.kind}'`;
			if (!derivesForm(upstream, witness.kind, witness.form)) return `upstream '${witness.kind}' does not derive the witness form`;
			if (authored.rules[witness.kind] === undefined) return `the grammar has no authored rule '${witness.kind}'`;
			if (derivesForm(authored, witness.kind, witness.form))
				return `the authored rule still derives the witness form through '${witness.kind}'`;
			if (withoutSet !== undefined && !derivesForm(withoutSet, witness.kind, witness.form))
				return `the authored rule refuses the witness form without the set, through '${witness.kind}'`;
			return undefined;
		}
	);
}

function judgeReauthored(
	grammar: string,
	enriched: StageDiagnosis,
	name: string,
	declared: DeclaredCause,
	upstream: Derivation,
	authored: Derivation,
	precedence: ReadonlyMap<string, SourceDynamicPrecedence> | undefined
): GrammarDiagnostic | undefined {
	const { cause, witnesses } = declared;
	if (!Object.hasOwn(PROVOKING_CODES, cause)) {
		return blocking(
			grammar,
			'rule-cause-mismatch',
			name,
			`rules: '${name}' is declared reauthored('${cause}'), which is not a cause. Declare one of: ${Object.keys(
				PROVOKING_CODES
			)
				.map((known) => `'${known}'`)
				.join(', ')}`,
			{ cause }
		);
	}
	if (!enriched.ruleNames.has(name)) {
		return blocking(
			grammar,
			'rule-cause-mismatch',
			name,
			`rules: '${name}' is declared reauthored('${cause}') but upstream declares no rule of that name. Declare it with vocabulary(body)`,
			{ cause }
		);
	}
	if (cause === 'rejects-valid-syntax' || cause === 'misreads-valid-syntax')
		return judgeValidSyntaxWitnesses(grammar, name, cause, witnesses, upstream, authored, precedence);
	if (isNarrowing(cause)) return judgeNarrowingWitnesses(grammar, 'rules', name, cause, witnesses, upstream, authored);
	if (cause === 'accepts-other-kind' || cause === 'semantic-gap')
		return judgeOtherKindWitnesses(grammar, name, witnesses, upstream, cause);
	const provoking = [
		...new Set(enriched.diagnostics.filter((d) => d.ownerKind === name && ANY_PROVOKING.has(d.code)).map((d) => d.code))
	].sort();
	if (provoking.length > 0) return undefined;
	return blocking(
		grammar,
		'rule-reauthored-without-cause',
		name,
		`rules: '${name}' replaces the upstream rule, but no diagnostic provokes the enriched shape (declared cause '${cause}'). Delete the entry so the upstream rule compiles as is`,
		{ cause }
	);
}

function judgeReservedSet(
	grammar: string,
	name: string,
	declaration: RuleCauseDeclaration,
	upstream: Derivation,
	authored: Derivation,
	withoutSet: Derivation
): readonly (GrammarDiagnostic | undefined)[] {
	const narrowing = Object.keys(NARROWING_JUSTIFICATIONS)
		.map((cause) => `'${cause}'`)
		.join(' or ');
	if (declaration.kind === 'vocabulary')
		return [
			blocking(
				grammar,
				'rule-cause-mismatch',
				name,
				`reserved: '${name}' is declared vocabulary, but a reserved set narrows what the word reads. Declare it reauthored with ${narrowing}`
			)
		];
	if (declaration.causes.length === 0)
		return [
			blocking(grammar, 'rule-cause-missing', name, `reserved: '${name}' is declared reauthored with no cause. Declare ${narrowing} with its witnesses`)
		];
	return declaration.causes.map(({ cause, witnesses }) =>
		isNarrowing(cause)
			? judgeNarrowingWitnesses(grammar, 'reserved', name, cause, witnesses, upstream, authored, withoutSet)
			: blocking(
					grammar,
					'rule-cause-mismatch',
					name,
					`reserved: '${name}' is declared reauthored('${cause}'), but a reserved set narrows what the word reads. Declare ${narrowing}`,
					{ cause }
				)
	);
}

function blocking(
	grammar: string,
	code: string,
	ownerKind: string,
	message: string,
	details?: Record<string, unknown>
): GrammarDiagnostic {
	return {
		scope: 'grammar',
		grammar,
		code,
		severity: 'error',
		ownerKind,
		message,
		canProceed: false,
		...(details ? { details } : {})
	};
}
