import type { SourceSpans } from '@semmetree/common';
import type { Engine as LanguageEngine } from '@semmetree/types';
import type {
	AnonymousNode,
	Definition,
	GroupExpressionArm,
	Grouping,
	ImmediateString,
	ListElement,
	NamedNode,
	NamedNodeExpressionArm,
	NamedNodeGroup,
	NamedNodePlain,
	NegatedField,
	Predicate,
	ScmAPI,
	String as QueryString
} from '@semmetree/scm';
import type { LeadMatch } from '@semmetree/model/effects';
import { loadPinnedBuild, type PinnedBuild } from '../bootstrap/pinned.ts';
import { type Anchor, type BindingFacts, type BindingPattern, type BindingsRoundTrip, type PatternReference, type ChildFact, type ClaimFact, type ContainerFact, type EmptySlotFact, type LeadLeadMatch, type MatchRead, type SlotFact, type PatternOrigin, type PredicateArgument, type CaptureSite, type PredicateFact, type TemplateFact, type UnclaimedFact, BindingsSyntaxError, WILDCARD, SUB_GRAMMARS } from './facts.ts';
import { type SlotSelector } from '@semmetree/model/node-model-portable';

type Kinds = LanguageEngine<ScmAPI>['kinds'];

function leafText(leaf: object): string {
	const text: unknown = (leaf as { readonly $text?: unknown }).$text;
	const read = typeof text === 'function' ? (text as (this: object) => unknown).call(leaf) : text;
	if (typeof read !== 'string') throw new Error('a bindings leaf has no text');
	return read;
}
type Engine = LanguageEngine<ScmAPI>;

let K: Kinds;
let engine: Engine;
let sourceSpans: PinnedBuild['common']['sourceSpans'];
let spanOf: PinnedBuild['utils']['spanOf'];
let loaded: Promise<void> | undefined;

function ready(): Promise<void> {
	loaded ??= (async () => {
		const pinned = await loadPinnedBuild();
		engine = await pinned.common.createEngine(pinned.scm.default);
		K = engine.kinds;
		({ sourceSpans } = pinned.common);
		({ spanOf } = pinned.utils);
	})();
	loaded.catch(() => {
		loaded = undefined;
	});
	return loaded;
}

type Expression = Definition.Parsed | NegatedField.Parsed | NamedNodeExpressionArm.Parsed | GroupExpressionArm.Parsed;
type PatternNode = NamedNode.Parsed | AnonymousNode.Parsed | Grouping.Parsed;

interface ParsedPattern extends PatternOrigin {
	readonly definition: Definition.Parsed;
	readonly offsetOf: (node: object) => number;
}

interface Visit {
	readonly node: PatternNode;
	readonly field: string | null;
	readonly anchor: Anchor | null;
	readonly adjacent: boolean;
	readonly parent: Visit | null;
	readonly alternation: Expression | null;
	readonly inherited: readonly ListElement.Parsed[];
	readonly children: Visit[];
	readonly negated: NegatedField.Parsed[];
	readonly claimed: Set<string>;
}

interface Anchored {
	readonly expression: Expression;
	readonly anchor: Anchor | null;
	readonly adjacent: boolean;
}

interface Pattern {
	readonly top: Visit;
	readonly nodes: readonly Visit[];
	readonly predicates: readonly Predicate.Parsed[];
}

interface Facts {
	readonly claims: ClaimFact[];
	readonly slots: SlotFact[];
	readonly containers: ContainerFact[];
	readonly templates: TemplateFact[];
	readonly unclaimed: UnclaimedFact[];
	readonly emptySlots: EmptySlotFact[];
}

function stringValue(node: QueryString.Parsed | ImmediateString.Parsed): string {
	return (node.stringContent() ?? [])
		.map((piece) => (piece.$type === K.EscapeSequence ? piece.content() : leafText(piece)))
		.join('');
}

function lineOf(text: string, spans: SourceSpans, offset: number): number {
	const index = spans.toIndices({ start: offset, end: offset }).start;
	let line = 1;
	for (let i = text.indexOf('\n'); i !== -1 && i < index; i = text.indexOf('\n', i + 1)) line += 1;
	return line;
}


function syntaxErrorAt(text: string, offsets: readonly number[]): BindingsSyntaxError {
	const spans = sourceSpans(text);
	return new BindingsSyntaxError([...new Set(offsets.map((offset) => lineOf(text, spans, offset)))].sort((a, b) => a - b));
}

async function parsedBindings(text: string): Promise<ReturnType<Engine['parse']>> {
	await ready();
	const root = engine.parse(text, { depth: Infinity });
	if (root.$errors.length > 0) throw syntaxErrorAt(text, root.$errors.map((region) => region.span.start));
	return root;
}

function patternsIn(text: string, root: ReturnType<Engine['parse']>): ParsedPattern[] {
	const spans = sourceSpans(text);
	const indexOf = (node: object): number => {
		const span = spanOf(node);
		if (span === undefined) throw new Error('bindings.scm: a parsed node carries no span');
		return spans.toIndices(span).start;
	};
	return root.definitions().map((definition) => {
		const span = spanOf(definition)!;
		const start = indexOf(definition);
		return { line: lineOf(text, spans, span.start), source: spans.slice(span), definition, offsetOf: (node: object) => indexOf(node) - start };
	});
}

async function parsedPatterns(text: string): Promise<ParsedPattern[]> {
	const patterns = patternsIn(text, await parsedBindings(text));
	if (patterns.length === 0 && text.trim() !== '') throw syntaxErrorAt(text, [0]);
	return patterns;
}

function captures(v: Visit): string[] {
	return [...v.node.elements(), ...v.inherited].flatMap((e) => (e.$type === K.Capture ? [leafText(e.name())] : []));
}

function mayBeAbsent(v: Visit): boolean {
	return [...v.node.elements(), ...v.inherited].some(
		(e) => e.$type === K.ListElementQuantifier && (e.quantifier() === K.Star || e.quantifier() === K.Qmark)
	);
}
function quantified(v: Visit): boolean {
	return [...v.node.elements(), ...v.inherited].some(
		(e) => e.$type === K.ListElementQuantifier && (e.quantifier() === K.Star || e.quantifier() === K.Plus)
	);
}

function kindOf(v: Visit): string | null {
	const node = v.node;
	switch (node.$type) {
		case K.NamedNodePlain: {
			const name = node.name();
			return typeof name === 'number' ? WILDCARD : leafText(name);
		}
		case K.NamedNodeSupertyped: {
			const name = node.name();
			return name.$type === K.ImmediateIdentifier ? leafText(name) : stringValue(name);
		}
		case K.AnonymousNode:
			return typeof node.name() === 'number' ? WILDCARD : null;
		case K.Grouping:
			return null;
	}
}

function namedKind(v: Visit): string | null {
	const kind = kindOf(v);
	return kind === WILDCARD ? null : kind;
}

function tokenText(v: Visit): string | null {
	if (v.node.$type !== K.AnonymousNode) return null;
	const name = v.node.name();
	return typeof name === 'number' ? null : stringValue(name);
}

const isGroup = (v: Visit): boolean => v.node.$type === K.Grouping;
const holdsNode = (v: Visit): boolean => !isGroup(v) || v.children.some(holdsNode);
const atTop = (v: Visit, top: Visit): boolean => v === top || (isGroup(top) && v.parent === top);
const UNCLAIMED = 'unclaimed';
const DROPPED = 'dropped';
const isPath = (capture: string): boolean => capture.includes('.');
const TOKEN_CLASSES: ReadonlySet<string> = new Set(['keyword', 'punctuation']);
const vocabCapture = (v: Visit, capture: string): boolean => isPath(capture) || v.claimed.has(capture);
const inClaimPosition = (v: Visit, capture: string, atTop: boolean): boolean =>
	vocabCapture(v, capture) || (atTop && !capture.startsWith('_'));
const isTokenClass = (capture: string): boolean => {
	const [root = capture, beneath = ''] = capture.split('.');
	return TOKEN_CLASSES.has(SUB_GRAMMARS.has(root) ? beneath : root);
};
const isClaim = (v: Visit, capture: string, atTop: boolean): boolean => inClaimPosition(v, capture, atTop) && !isTokenClass(capture);

function placement(v: Visit): SlotSelector {
	const kind = namedKind(v);
	if (v.field !== null || kind !== null) return { field: v.field, kind, after: null, anchor: v.anchor };
	const siblings = v.parent?.children ?? [];
	const previous = siblings
		.slice(0, siblings.indexOf(v))
		.filter((sibling) => tokenText(sibling) === null)
		.at(-1);
	return { field: null, kind: null, after: previous === undefined ? null : placement(previous), anchor: v.anchor };
}

const neighbour = (v: Visit): SlotSelector => ({ ...placement(v), anchor: null });

function selector(v: Visit): SlotSelector {
	const siblings = v.parent?.children ?? [];
	const at = siblings.indexOf(v);
	const previous = v.adjacent ? siblings[at - 1] : undefined;
	const following = siblings[at + 1];
	const next = following?.adjacent === true ? following : undefined;
	const own = placement(v);
	if (previous === undefined && next === undefined) return own;
	return { ...own, adjacent: { ...(previous && { previous: neighbour(previous) }), ...(next && { next: neighbour(next) }) } };
}

const joined = (v: Visit): boolean => v.adjacent || v.parent?.children[v.parent.children.indexOf(v) + 1]?.adjacent === true;

function refuse(origin: PatternOrigin, reason: string): never {
	throw new Error(`bindings.scm line ${origin.line}: ${reason}`);
}

const SIBLING_ANCHOR = 'an anchor between grouped patterns ties siblings that share no parent below a claim';

function anchorAt(group: NamedNodeGroup.Parsed, index: number, count: number): Anchor | null {
	const first = index === 0 && group.anchor() === true;
	const last = index === count - 1 && group.$type === K.NamedNodeGroupAnchoredLast;
	return first && last ? 'only' : first ? 'first' : last ? 'last' : null;
}

type Joined = { readonly expression: Expression; readonly adjacent: boolean };

function joinedOf(expression: Expression): readonly Joined[] {
	if (expression.$type !== K.NamedNodeExpressionArm) return [{ expression, adjacent: false }];
	const [first, ...rest] = joinedOf(expression.right());
	return [...joinedOf(expression.left()), ...(first ? [{ ...first, adjacent: true }, ...rest] : [])];
}

function expressionsOf(node: PatternNode, origin: PatternOrigin): readonly Anchored[] {
	switch (node.$type) {
		case K.NamedNodePlain:
		case K.NamedNodeSupertyped: {
			const group = node.namedNodeGroup();
			if (group === undefined) return [];
			const expressions = (
				group.$type === K.NamedNodeGroupChildren ? group.namedNodeExpressions() : [...group.namedNodeExpressions(), group.last()]
			).flatMap(joinedOf);
			return expressions.map(({ expression, adjacent }, i) => ({ expression, adjacent, anchor: anchorAt(group, i, expressions.length) }));
		}
		case K.Grouping: {
			const groups = node.groupingGroups();
			if (groups.some((g) => g.anchor() === true)) refuse(origin, SIBLING_ANCHOR);
			return groups.map((g) => ({ expression: g.groupExpression(), anchor: null, adjacent: false }));
		}
		case K.AnonymousNode:
			return [];
	}
}

function refuseLooseAnchors(parent: Visit, origin: PatternOrigin): void {
	for (const v of parent.children) {
		if (v.anchor === null && !joined(v)) continue;
		if (tokenText(v) !== null && (joined(v) || captures(v).length === 0)) refuse(origin, 'an anchor next to a token: an anchor names the nodes it ties together');
		if (tokenText(v) !== null) continue;
		if (isGroup(v) || v.alternation !== null) refuse(origin, 'an anchor next to a grouping or an alternation ties no one node');
		if (mayBeAbsent(v)) refuse(origin, 'an anchor next to a node the pattern makes optional ties nothing when the node is absent');
	}
}

function readPattern(top: PatternNode, inherited: readonly ListElement.Parsed[], origin: PatternOrigin): Pattern {
	const nodes: Visit[] = [];
	const predicates: Predicate.Parsed[] = [];
	const visit = (
		node: PatternNode,
		field: string | null,
		anchor: Anchor | null,
		adjacent: boolean,
		parent: Visit | null,
		alternation: Expression | null,
		inherited: readonly ListElement.Parsed[]
	): Visit => {
		const v: Visit = { node, field, anchor, adjacent, parent, alternation, inherited, children: [], negated: [], claimed: new Set() };
		nodes.push(v);
		for (const { expression, anchor, adjacent } of expressionsOf(node, origin)) place(expression, null, anchor, adjacent, v, null, []);
		refuseLooseAnchors(v, origin);
		return v;
	};
	const place = (
		expression: Expression,
		field: string | null,
		anchor: Anchor | null,
		adjacent: boolean,
		parent: Visit,
		alternation: Expression | null,
		inherited: readonly ListElement.Parsed[]
	): void => {
		switch (expression.$type) {
			case K.NamedNodePlain:
			case K.NamedNodeSupertyped:
			case K.AnonymousNode:
			case K.Grouping:
				parent.children.push(visit(expression, field, anchor, adjacent, parent, alternation, inherited));
				return;
			case K.FieldDefinition:
				place(expression.definition(), leafText(expression.name()), anchor, adjacent, parent, alternation, inherited);
				return;
			case K.List:
				for (const option of expression.definitions())
					place(option, field, anchor, adjacent, parent, expression, [...inherited, ...expression.elements()]);
				return;
			case K.NamedNodeExpressionArm:
			case K.GroupExpressionArm:
				return refuse(origin, SIBLING_ANCHOR);
			case K.Predicate:
			case K.NegatedField:
			case K.MissingNode:
				if (anchor !== null || adjacent) refuse(origin, 'an anchor pins a child node; a predicate, negated field or missing node is none');
				if (expression.$type === K.Predicate) predicates.push(expression);
				if (expression.$type === K.NegatedField) parent.negated.push(expression);
				return;
		}
	};
	const pattern = { top: visit(top, null, null, false, null, null, inherited), nodes, predicates };
	const claim = directivesOf(predicates).get('claim');
	if (claim === true) refuse(origin, '#set! claim names the capture it makes a claim');
	if (claim !== undefined) {
		const holders = nodes.filter((v) => captures(v).includes(claim));
		if (holders.length === 0) refuse(origin, `#set! claim names @${claim}, which the pattern does not capture`);
		for (const v of holders) v.claimed.add(claim);
	}
	return pattern;
}

function templateOf(predicate: Predicate.Parsed): Omit<TemplateFact, 'vocabs'> | null {
	if (predicate.prefix() !== K.Pound || predicate.type() !== K.Qmark || leafText(predicate.name()) !== 'match') return null;
	const [target, regex] = predicate.parameters() ?? [];
	if (target?.$type !== K.Capture || regex?.$type !== K.String) return null;
	const rx = stringValue(regex);
	const holes = [...rx.matchAll(/\(\?<(\w+)>/g)].map((m) => m[1] ?? '');
	if (holes.length === 0 || !rx.startsWith('^') || !rx.endsWith('$')) return null;
	return { target: leafText(target.name()), template: rx.slice(1, -1).replace(/\(\?<\w+>[^)]*\)/g, '${string}'), holes, match: rx };
}

function predicateFact(predicate: Predicate.Parsed): Omit<PredicateFact, 'subject'> | null {
	if (predicate.prefix() !== K.Pound || predicate.type() !== K.Qmark) return null;
	const parameters = predicate.parameters() ?? [];
	const [subject] = parameters;
	const tested = subject?.$type === K.Capture ? leafText(subject.name()) : null;
	return {
		operator: leafText(predicate.name()),
		capture: tested,
		arguments: parameters.slice(tested === null ? 0 : 1).flatMap((a): PredicateArgument[] => {
			switch (a.$type) {
				case K.Capture:
					return [{ capture: leafText(a.name()) }];
				case K.String:
					return [{ text: stringValue(a) }];
				case K.Identifier:
					return [{ text: leafText(a) }];
				default:
					return [];
			}
		})
	};
}

function captureSite(claim: Visit, capture: string, nodes: readonly Visit[]): CaptureSite | null {
	const at = nodes.find((v) => captures(v).includes(capture));
	return at === undefined ? null : siteOf(claim, at);
}

function siteOf(claim: Visit, at: Visit): CaptureSite | null {
	let up = 0;
	for (let holder: Visit | null = claim; holder !== null; holder = holder.parent) {
		if (holder !== claim) {
			if (kindOf(holder) === null) continue;
			up++;
		}
		const down: Visit[] = [];
		let cursor: Visit | null = at;
		for (; cursor !== null && cursor !== holder; cursor = cursor.parent) if (!isGroup(cursor)) down.push(cursor);
		if (cursor === holder) return { up, down: down.reverse().map(selector) };
	}
	return null;
}

function leadsToPresence(v: Visit): boolean {
	return (tokenText(v) !== null && captures(v).length > 0) || v.children.some(leadsToPresence);
}

function placesClaim(v: Visit): boolean {
	return captures(v).some((name) => vocabCapture(v, name) && !isTokenClass(name)) || v.children.some(placesClaim);
}

const capturesSlot = (v: Visit): boolean => captures(v).some((name) => !vocabCapture(v, name) && !name.startsWith('_') && name !== 'element');

const leadsList = (v: Visit): boolean => v.anchor === 'first' && capturesSlot(v);

const within = (v: Visit, root: Visit): boolean => {
	for (let cursor: Visit | null = v; cursor !== null; cursor = cursor.parent) if (cursor === root) return true;
	return false;
};

function predicateReason(operator: string): string {
	return operator === 'not-kind-eq' ? 'a negated kind' : operator === 'kind-eq' ? 'a kind predicate' : 'a text test';
}

function matchOf(root: Visit, nodes: readonly Visit[], predicates: readonly Omit<PredicateFact, 'subject'>[]): MatchRead {
	const tested = predicates.find((p) => p.capture !== null && nodes.some((v) => captures(v).includes(p.capture!) && within(v, root)));
	if (tested !== undefined) return { refused: predicateReason(tested.operator) };
	const read = (v: Visit): MatchRead => {
		if (v.children.some((child) => mayBeAbsent(child) || quantified(child))) return { refused: 'a quantifier' };
		if (v.negated.length > 0) return { refused: 'a negated field' };
		if (tokenText(v) !== null) return { refused: 'a text test' };
		const kind = kindOf(v);
		if (kind === WILDCARD) return { refused: 'a wildcard' };
		if (kind === null) return { refused: 'a grouping' };
		const restrictions: Visit[][] = [];
		for (const child of v.children) {
			const group = child.alternation === null ? undefined : restrictions.find((r) => r[0]!.alternation === child.alternation);
			if (group !== undefined) group.push(child);
			else restrictions.push([child]);
		}
		if (restrictions.length > 1) return { refused: 'a second restriction on one kind' };
		const [options] = restrictions;
		if (options === undefined) return { match: { kind } };
		if (options.some((option) => option.field !== options[0]!.field)) return { refused: 'an alternation over two fields' };
		const admits: LeadMatch[] = [];
		for (const option of options) {
			const arm = read(option);
			if ('refused' in arm) return arm;
			admits.push(arm.match);
		}
		return { match: { kind, within: { field: options[0]!.field, admits } } };
	};
	return read(root);
}

function siblingsOf(holder: Visit): readonly Visit[] {
	return holder.children.flatMap((v) =>
		isGroup(v) ? siblingsOf(v) : tokenText(v) !== null || v.alternation !== null || mayBeAbsent(v) ? [] : [v]
	);
}

const negatedFields = (v: Visit): readonly string[] => (isGroup(v) ? [] : v.negated.map((negated) => leafText(negated.identifier())));

const absentAt = ({ up, down }: CaptureSite, v: Visit): ChildFact[] =>
	negatedFields(v).map((field) => ({ subject: { up, down: [...down, { field, kind: null, after: null, anchor: null }] }, absent: true }));

function childFacts(claim: Visit, origin: PatternOrigin): ChildFact[] {
	const out: ChildFact[] = [];
	const at = (v: Visit): CaptureSite => siteOf(claim, v) ?? refuse(origin, 'a node below the claimed node has no site');
	const walk = (holder: Visit): void => {
		if (holder !== claim) out.push(...absentAt(at(holder), holder));
		if (!isGroup(holder)) {
			const siblings = siblingsOf(holder);
			if (siblings.length > 1 || siblings.some((v) => v.anchor !== null))
				out.push({ subject: at(holder), siblings: siblings.map((v) => ({ selector: selector(v), bare: v.children.length === 0 })) });
		}
		const seen = new Set<Expression>();
		for (const child of holder.children) {
			if (mayBeAbsent(child) || leadsToPresence(child) || placesClaim(child)) continue;
			if (child.alternation !== null) {
				if (seen.has(child.alternation)) continue;
				seen.add(child.alternation);
				const options = holder.children.filter((c) => c.alternation === child.alternation);
				const kinds = options.map((option) => (option.children.length === 0 ? namedKind(option) : null));
				if (kinds.some((kind) => kind === null))
					refuse(origin, 'an alternation below the claimed node tests only named nodes with nothing below them');
				out.push({ subject: at(child), kinds: kinds as string[], captured: options.some(capturesSlot) });
				continue;
			}
			if (isGroup(child)) {
				walk(child);
				continue;
			}
			const text = tokenText(child);
			if (text !== null) {
				if (holder === claim) continue;
				out.push(child.field === null ? { subject: at(holder), token: text } : { subject: at(child), text });
				continue;
			}
			const kind = kindOf(child);
			if (kind !== WILDCARD && kind !== null) out.push({ subject: at(child), kinds: [kind], captured: capturesSlot(child) });
			else if (!capturesSlot(child)) out.push({ subject: at(child), present: true });
			walk(child);
		}
	};
	walk(claim);
	return out;
}

function claimFact(
	v: Visit,
	vocab: string,
	top: Visit,
	nodes: readonly Visit[],
	carried: ReadonlySet<Visit>,
	patternPredicates: readonly Omit<PredicateFact, 'subject'>[],
	origin: PatternOrigin
): ClaimFact {
	const predicates = patternPredicates.map((p) => ({
		...p,
		arguments: p.arguments.map((a) => ('capture' in a ? { ...a, site: captureSite(v, a.capture, nodes) } : a)),
		subject: p.capture === null ? null : captureSite(v, p.capture, nodes)
	}));
	const first = v.children[0];
	const kind = isGroup(v) ? (first === undefined ? null : kindOf(first)) : kindOf(v);
	const anonymous = isGroup(v) ? first : v;
	const token = kind === null && anonymous !== undefined ? tokenText(anonymous) : null;
	const toplevel = atTop(v, top);
	const within: string[] = [];
	for (let cursor = v.parent; cursor !== null; cursor = cursor.parent) {
		const enclosing = kindOf(cursor);
		if (enclosing !== null) within.push(enclosing);
	}
	const read = isGroup(v) || v.children.length === 0 ? undefined : matchOf(v, nodes, patternPredicates);
	const match = read !== undefined && 'match' in read && read.match.within !== undefined ? { match: read.match } : {};
	const tests = testsOf(v, origin);
	const beside = nodes.flatMap((at) => {
		const site = carried.has(at) ? siteOf(v, at) : null;
		return site === null || site.up === 0 ? [] : absentAt(site, at);
	});
	return {
		vocab,
		kind,
		field: v.field,
		predicates,
		toplevel,
		within,
		...tests,
		children: [...tests.children, ...beside],
		line: origin.line,
		...match,
		...(token === null ? {} : { token })
	};
}

type NodeTests = Pick<ClaimFact, 'fieldLiterals' | 'absent' | 'tokens' | 'children'>;

function testsOf(v: Visit, origin: PatternOrigin): NodeTests {
	const fieldLiterals: Record<string, string> = {};
	const tokens: string[] = [];
	for (const child of v.children) {
		const text = tokenText(child);
		if (text === null || child.alternation !== null) continue;
		if (child.field !== null) {
			if (!isGroup(v)) fieldLiterals[child.field] = text;
		} else if (captures(child).length === 0) tokens.push(text);
	}
	return {
		fieldLiterals,
		absent: negatedFields(v),
		tokens,
		children: isGroup(v) ? [] : childFacts(v, origin)
	};
}

function placementTest(v: Visit, chain: ReadonlySet<Visit>, carried: ReadonlySet<Visit>, origin: PatternOrigin): string | undefined {
	const { fieldLiterals, absent, tokens, children } = testsOf(v, origin);
	const [field, text] = Object.entries(fieldLiterals)[0] ?? [];
	if (field !== undefined) return `${field}: ${JSON.stringify(text)}`;
	if (tokens[0] !== undefined) return JSON.stringify(tokens[0]);
	if (absent[0] !== undefined && chain.has(v)) return `!${absent[0]}`;
	const kept = new Set([...carried].flatMap((at) => {
		const site = siteOf(v, at);
		return site?.up === 0 ? [site, ...absentAt(site, at).map(({ subject }) => subject)].map((held) => JSON.stringify(held)) : [];
	}));
	const facts = (isGroup(v) ? childFacts(v, origin) : children).filter((child) => !kept.has(JSON.stringify(child.subject)));
	const fact = facts.find((child) => !('siblings' in child)) ?? facts[0];
	return fact === undefined ? undefined : childTestText(fact);
}

const selectorText = ({ field, kind }: SlotSelector, of: string = `(${kind ?? '_'})`): string => `${field === null ? '' : `${field}: `}${of}`;

function childTestText(fact: ChildFact): string {
	const step = fact.subject.down.at(-1);
	const at = (of: string): string => (step === undefined ? of : selectorText(step, of));
	if ('kinds' in fact) return at(fact.kinds.length === 1 ? `(${fact.kinds[0]})` : `[${fact.kinds.map((kind) => `(${kind})`).join(' ')}]`);
	if ('text' in fact) return at(JSON.stringify(fact.text));
	if ('token' in fact) return `${JSON.stringify(fact.token)} in ${at(`(${step?.kind ?? '_'})`)}`;
	if ('present' in fact) return at('(_)');
	if ('absent' in fact) return `!${step?.field}`;
	return `the order of ${fact.siblings.map((sibling) => selectorText(sibling.selector)).join(' and ')}`;
}

function slotFact(
	v: Visit,
	name: string,
	top: Visit,
	topKind: string | null,
	claimed: ReadonlyMap<Visit, readonly number[]>,
	leadMatch: LeadLeadMatch | undefined
): SlotFact | null {
	const parent = v.parent;
	if (parent === null || isGroup(parent)) return null;
	const owner = kindOf(parent);
	if (owner === null) return null;
	const home = claimedHome(parent, top, claimed);
	const homeKind = home === top ? topKind : kindOf(home);
	const direct = parent === home || homeKind === null;
	const claims = claimed.get(direct ? parent : home);
	const of = { ...(claims === undefined ? {} : { claims }), ...(leadMatch === undefined ? {} : { leadMatch }) };
	const token = tokenText(v);
	if (name === DROPPED) return { route: 'dropped', owner, ...selector(v), ...(token === null ? {} : { token }), ...(direct || homeKind === null ? {} : { home: homeKind }), ...of };
	if (direct) {
		if (token !== null && v.field === null) return { route: 'presence', owner, name, token, via: [], ...anchorOf(v), ...of };
		return isGroup(v) && v.field === null ? null : { route: 'rename', owner, name, ...selector(v), ...(token === null ? {} : { token }), ...of };
	}
	const via: SlotSelector[] = [];
	for (let cursor: Visit | null = parent; cursor !== null && cursor !== home; cursor = cursor.parent)
		if (kindOf(cursor) !== null) via.push(selector(cursor));
	if (token !== null) return { route: 'presence', owner: homeKind, name, token, via, ...anchorOf(v), ...of };
	const holds = heldKinds(v);
	const follows = followedCapture(v);
	return {
		route: 'nested',
		owner: homeKind,
		name,
		parent: owner,
		multiple: quantified(v),
		via,
		...selector(v),
		...(holds.length === 0 ? {} : { holds }),
		...(follows === undefined ? {} : { follows }),
		...of
	};
}

function heldKinds(v: Visit): string[] {
	return v.children.flatMap((child) => {
		const kind = isGroup(child) || captures(child).length > 0 || tokenText(child) !== null ? null : namedKind(child);
		return kind === null || kind === WILDCARD ? [] : [kind];
	});
}

function followedCapture(v: Visit): string | undefined {
	const siblings = v.parent?.children ?? [];
	const previous = siblings.slice(0, siblings.indexOf(v)).findLast(capturesSlot);
	return previous === undefined ? undefined : captures(previous).find((name) => !vocabCapture(previous, name) && !name.startsWith('_') && name !== 'element');
}

const anchorOf = (v: Visit): { readonly anchor?: Anchor } => (v.anchor === null || tokenText(v) === null ? {} : { anchor: v.anchor });

function claimedHome(parent: Visit, top: Visit, claimed: ReadonlyMap<Visit, readonly number[]>): Visit {
	for (let cursor: Visit | null = parent; cursor !== null && cursor !== top; cursor = cursor.parent)
		if (claimed.has(cursor)) return cursor;
	return top;
}

function containerFact(
	kind: string,
	element: Visit,
	nodes: readonly Visit[],
	tested: ReadonlySet<string>,
	reason: string | null,
	pattern: PatternOrigin
): ContainerFact {
	if (nodes.some((v) => v.anchor !== null || joined(v))) refuse(pattern, 'a container reads every child of its kind; an anchor would pick one');
	return {
		kind,
		element: selector(element),
		captures: nodes.flatMap((v) =>
			captures(v)
				.filter((name) => name !== 'element' && name !== DROPPED && !name.startsWith('_'))
				.map((name) => ({ name, token: tokenText(v), multiple: quantified(v), ...selector(v), ...(tested.has(name) ? { tested: true as const } : {}) }))
		),
		dropped: nodes.filter((v) => captures(v).includes(DROPPED)).map(selector),
		reason,
		pattern
	};
}

const DIRECTIVES: ReadonlySet<string> = new Set(['claim', 'default', 'empty', 'part', 'reason', 'value']);
const CLAIM_DIRECTIVES = ['default', 'part', 'value'] as const;

function directivesOf(predicates: readonly Predicate.Parsed[]): ReadonlyMap<string, string | true> {
	const out = new Map<string, string | true>();
	for (const predicate of predicates) {
		if (leafText(predicate.name()) !== 'set' || predicate.type() !== K.Bang) continue;
		const [key, value] = predicate.parameters() ?? [];
		if (key?.$type !== K.Identifier || out.has(leafText(key))) continue;
		out.set(leafText(key), value?.$type === K.String ? stringValue(value) : value?.$type === K.Identifier ? leafText(value) : true);
	}
	return out;
}

const NUMBER_VALUE = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/;

const EXACT_VALUE = 'exact';

function valueOf(declared: string | true | undefined, origin: PatternOrigin): boolean | number | typeof EXACT_VALUE | undefined {
	if (declared === undefined) return undefined;
	if (declared === EXACT_VALUE) return declared;
	if (declared === 'true' || declared === 'false') return declared === 'true';
	if (declared !== true && NUMBER_VALUE.test(declared)) return Number(declared);
	return refuse(origin, `#set! value takes true, false, a number or exact, not ${declared === true ? 'nothing' : declared}`);
}

function partOf(declared: string | true | undefined, origin: PatternOrigin): string | undefined {
	if (declared === undefined) return undefined;
	return declared === true ? refuse(origin, '#set! part names the path whose part the capture reads as') : declared;
}

function defaultOf(declared: string | true | undefined, marksKind: boolean, origin: PatternOrigin): boolean {
	if (declared === undefined) return false;
	if (declared !== true) refuse(origin, `#set! default takes no value, not ${declared}`);
	return marksKind || refuse(origin, '#set! default stands on a top-level claim of a kind');
}

function claimName(capture: string): Pick<ClaimFact, 'vocab' | 'place'> {
	const dot = capture.lastIndexOf('.');
	const suffix = capture.slice(dot + 1);
	return dot > 0 && /^[A-Z][A-Za-z0-9]*$/.test(suffix) ? { vocab: capture.slice(0, dot), place: suffix } : { vocab: capture };
}

function bareKindOf(top: PatternNode, origin: PatternOrigin): NamedNodePlain.Parsed | undefined {
	if (top.$type !== K.Grouping || top.elements().length > 0) return undefined;
	const [node, ...others] = expressionsOf(top, origin).flatMap(({ expression }) => (expression.$type === K.Predicate ? [] : [expression]));
	return node?.$type === K.NamedNodePlain && others.length === 0 && node.elements().length === 0 && expressionsOf(node, origin).length === 0 ? node : undefined;
}

function emptySlotOf({ nodes, predicates }: Pattern, whole: PatternNode | undefined, origin: PatternOrigin): EmptySlotFact {
	const stated = predicates.map((predicate) => predicate.parameters() ?? []).filter(([key]) => key?.$type === K.Identifier && leafText(key) === 'empty');
	const [, name, ...more] = stated[0] ?? [];
	if (stated.length !== 1 || more.length > 0 || name?.$type !== K.Identifier) refuse(origin, '#set! empty names the one slot of the kind that is always an empty list');
	const bare = whole === undefined || predicates.length > 1 ? undefined : bareKindOf(whole, origin);
	const held = nodes.find((v) => v.node === bare);
	const owner = held === undefined ? null : kindOf(held);
	if (owner === null || owner === WILDCARD) refuse(origin, '#set! empty stands on a pattern of one kind and nothing else, beside the claim of that kind');
	return { owner, name: leafText(name), line: origin.line };
}

function reasonOf(predicates: readonly Predicate.Parsed[]): string | null {
	const reason = directivesOf(predicates).get('reason');
	return typeof reason === 'string' ? reason : null;
}

function refuseUncarried({ predicates }: Pattern, claims: readonly ClaimFact[], origin: PatternOrigin): void {
	if (claims.some((claim) => claim.toplevel)) return;
	const directives = directivesOf(predicates);
	const uncarried = CLAIM_DIRECTIVES.find((directive) => directives.has(directive));
	if (uncarried !== undefined) refuse(origin, `#set! ${uncarried} stands on a top-level claim, and this pattern has none`);
}

function patternFacts(pattern: Pattern, whole: PatternNode | undefined, facts: Facts, origin: PatternOrigin): void {
	const { top, nodes, predicates } = pattern;
	for (const key of directivesOf(predicates).keys()) if (!DIRECTIVES.has(key)) refuse(origin, `#set! ${key} is not a bindings directive; the bindings read ${[...DIRECTIVES].slice(0, -1).join(', ')} and ${[...DIRECTIVES].at(-1)}`);
	if (directivesOf(predicates).has('empty')) {
		const empty = emptySlotOf(pattern, whole, origin);
		const other = facts.emptySlots.find(({ owner, name }) => owner === empty.owner && name === empty.name);
		if (other !== undefined) refuse(origin, `#set! empty names ${empty.name} of ${empty.owner}, which line ${other.line} states already`);
		facts.emptySlots.push(empty);
		return;
	}
	const unclaimed = nodes.filter((v) => captures(v).includes(UNCLAIMED));
	if (unclaimed.length > 0) {
		const reason = reasonOf(predicates);
		for (const v of unclaimed) {
			const kind = kindOf(v);
			if (kind !== null) facts.unclaimed.push({ kind, reason });
		}
		return;
	}
	const claimPredicates = predicates.flatMap((p) => predicateFact(p) ?? []);
	const tested = new Set(claimPredicates.flatMap((p) => [...(p.capture === null ? [] : [p.capture]), ...p.arguments.flatMap((a) => ('capture' in a ? [a.capture] : []))]));
	const topKind = kindOf(top);
	const element = nodes.find((v) => captures(v).includes('element'));
	const roots = nodes.filter((v) => atTop(v, top) && !(v === top && isGroup(v)) && holdsNode(v));
	const owner = roots.length === 1 && !isGroup(roots[0]!) ? roots[0] : undefined;
	const ownerKind = owner === undefined ? null : kindOf(owner);
	if (
		owner !== undefined &&
		ownerKind !== null &&
		element !== undefined &&
		!captures(owner).some((name) => vocabCapture(owner, name) && !isTokenClass(name))
	) {
		facts.containers.push(containerFact(ownerKind, element, nodes, tested, reasonOf(predicates), origin));
		return;
	}
	const vocabs = nodes.flatMap((v) => captures(v).filter((name) => vocabCapture(v, name) && !isTokenClass(name)).map((name) => claimName(name).vocab));
	const templates = predicates.flatMap((predicate): TemplateFact[] => {
		const template = templateOf(predicate);
		return template === null ? [] : [{ vocabs, ...template }];
	});
	facts.templates.push(...templates);
	const carried = new Set<Visit>();
	for (const v of nodes)
		if (captures(v).some((name) => tested.has(name))) for (let cursor: Visit | null = v; cursor !== null; cursor = cursor.parent) carried.add(cursor);
	const claimed = new Map<Visit, number[]>();
	for (const v of nodes) {
		for (const name of captures(v)) {
			if (!inClaimPosition(v, name, v === top) || !isClaim(v, name, v === top)) continue;
			refuseConstrainedPlacement(v, name, top, carried, origin);
			(claimed.get(v) ?? claimed.set(v, []).get(v))?.push(facts.claims.length);
			const { vocab, place } = claimName(name);
			const claim = claimFact(v, vocab, top, nodes, carried, claimPredicates, origin);
			if (place !== undefined && (claim.kind === null || !claim.toplevel)) refuse(origin, 'a narrowing names a top-level claim of a kind');
			const value = atTop(v, top) ? valueOf(directivesOf(predicates).get('value'), origin) : undefined;
			const isDefault = defaultOf(directivesOf(predicates).get('default'), claim.kind !== null && claim.kind !== WILDCARD && claim.toplevel, origin);
			const part = atTop(v, top) ? partOf(directivesOf(predicates).get('part'), origin) : undefined;
			facts.claims.push({
				...claim,
				...(value === undefined ? {} : value === EXACT_VALUE ? { exact: true as const } : { value }),
				...(part === undefined ? {} : { part }),
				...(isDefault ? { default: true as const } : {}),
				...(place === undefined ? {} : { place }),
				...(templates[0] === undefined ? {} : { template: templates[0] })
			});
		}
	}
	for (const v of nodes) {
		const slots: SlotFact[] = [];
		for (const name of captures(v)) {
			if (inClaimPosition(v, name, v === top) || name.startsWith('_') || name === 'element') continue;
			const leadMatch = leadsList(v) ? { line: origin.line, ...matchOf(v, nodes, claimPredicates) } : undefined;
			const slot: SlotFact | null = kindPresence(slots[0], v, name) ?? slotFact(v, name, owner ?? top, owner === undefined ? topKind : ownerKind, claimed, leadMatch);
			if (slot !== null) slots.push(tested.has(name) ? { ...slot, tested: true } : slot);
		}
		facts.slots.push(...slotNamed(slots));
	}
}

function refuseConstrainedPlacement(claim: Visit, vocab: string, top: Visit, carried: ReadonlySet<Visit>, origin: PatternOrigin): void {
	const placed = !atTop(claim, top);
	const chain = new Set<Visit>();
	for (let cursor: Visit | null = claim; cursor !== null; cursor = cursor.parent) {
		chain.add(cursor);
		if (cursor.anchor !== null || joined(cursor))
			refuse(origin, `an anchor at ${kindOf(cursor) ?? 'a group'} places the claim @${vocab}; an anchor constrains only a step below the claimed node`);
		if (placed && cursor !== claim) refusePlacementTest(cursor, vocab, chain, carried, origin);
	}
	if (placed) for (const site of carried) if (!chain.has(site)) refusePlacementTest(site, vocab, chain, carried, origin);
}

function refusePlacementTest(v: Visit, vocab: string, chain: ReadonlySet<Visit>, carried: ReadonlySet<Visit>, origin: PatternOrigin): void {
	const test = placementTest(v, chain, carried, origin);
	if (test !== undefined) refuse(origin, `${test} at ${kindOf(v) ?? 'a group'} constrains the placed claim @${vocab}; a placement keeps only the path to the claimed node`);
}

function kindPresence(first: SlotFact | undefined, v: Visit, name: string): SlotFact | null {
	const kind = namedKind(v);
	if (first === undefined || kind === null || first.route === 'presence' || first.route === 'dropped') return null;
	return { route: 'kind', owner: first.owner, name, slot: first.name, kind, ...(first.claims === undefined ? {} : { claims: first.claims }) };
}

function slotNamed(slots: readonly SlotFact[]): readonly SlotFact[] {
	const [first, ...rest] = slots;
	if (first?.route !== 'rename' || first.field === null || !rest.some((m) => m.route === 'kind')) return slots;
	return [{ ...first, kind: null }, ...rest];
}

function patternsOf(
	definition: Definition.Parsed,
	inherited: readonly ListElement.Parsed[]
): [PatternNode, readonly ListElement.Parsed[]][] {
	switch (definition.$type) {
		case K.NamedNodePlain:
		case K.NamedNodeSupertyped:
		case K.AnonymousNode:
		case K.Grouping:
			return [[definition, inherited]];
		case K.List:
			return definition.definitions().flatMap((option) => patternsOf(option, [...inherited, ...definition.elements()]));
		default:
			return [];
	}
}

export async function readBindingsInProcess(text: string): Promise<BindingFacts> {
	const facts: Facts = { claims: [], slots: [], containers: [], templates: [], unclaimed: [], emptySlots: [] };
	for (const { definition, ...origin } of await parsedPatterns(text)) {
		for (const [top, inherited] of patternsOf(definition, [])) {
			const pattern = readPattern(top, inherited, origin);
			const before = facts.claims.length;
			patternFacts(pattern, top === definition ? top : undefined, facts, origin);
			refuseUncarried(pattern, facts.claims.slice(before), origin);
		}
	}
	return facts;
}


function* referencesIn(expression: Expression, at: (node: object) => number): Generator<PatternReference> {
	switch (expression.$type) {
		case K.NamedNodePlain: {
			const name = expression.name();
			if (typeof name !== 'number' && leafText(name) !== 'ERROR') yield { kind: 'node', name: leafText(name), at: at(name) };
			yield* groupReferences(expression, at);
			return;
		}
		case K.NamedNodeSupertyped: {
			const name = expression.name();
			yield { kind: 'node', name: leafText(expression.supertype()), at: at(expression.supertype()) };
			yield name.$type === K.ImmediateIdentifier
				? { kind: 'node', name: leafText(name), at: at(name) }
				: { kind: 'token', name: stringValue(name) };
			yield* groupReferences(expression, at);
			return;
		}
		case K.AnonymousNode: {
			const name = expression.name();
			if (typeof name !== 'number') yield { kind: 'token', name: stringValue(name) };
			return;
		}
		case K.MissingNode: {
			const name = expression.name();
			if (name === undefined) return;
			yield name.$type === K.Identifier
				? { kind: 'node', name: leafText(name), at: at(name) }
				: { kind: 'token', name: stringValue(name) };
			return;
		}
		case K.FieldDefinition:
			yield { kind: 'field', name: leafText(expression.name()) };
			yield* referencesIn(expression.definition(), at);
			return;
		case K.NegatedField:
			yield { kind: 'field', name: leafText(expression.identifier()) };
			return;
		case K.List:
			for (const option of expression.definitions()) yield* referencesIn(option, at);
			return;
		case K.Grouping:
			for (const group of expression.groupingGroups()) yield* referencesIn(group.groupExpression(), at);
			return;
		case K.NamedNodeExpressionArm:
		case K.GroupExpressionArm:
			yield* referencesIn(expression.left(), at);
			yield* referencesIn(expression.right(), at);
			return;
		case K.Predicate:
			return;
	}
}

function* groupReferences(node: NamedNode.Parsed, at: (node: object) => number): Generator<PatternReference> {
	const group = node.namedNodeGroup();
	if (group === undefined) return;
	const expressions =
		group.$type === K.NamedNodeGroupChildren
			? group.namedNodeExpressions()
			: [...group.namedNodeExpressions(), group.last()];
	for (const expression of expressions) yield* referencesIn(expression, at);
}

export async function bindingPatternsInProcess(text: string): Promise<BindingPattern[]> {
	return (await parsedPatterns(text)).map(({ line, source, definition, offsetOf }) => ({ line, source, references: [...referencesIn(definition, offsetOf)] }));
}

export async function roundTripBindingsInProcess(text: string): Promise<BindingsRoundTrip> {
	await ready();
	const root = engine.parse(text);
	return { errors: [...root.$errors], rendered: engine.render(root).toString() };
}
