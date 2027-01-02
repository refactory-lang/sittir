import { type ClaimFact, type ContainerCapture, KNOWN_PREDICATE_OPERATORS, SUB_GRAMMARS, WILDCARD, claimTests, isFixedText } from './facts.ts';
import { type ModelSlot } from '@semmetree/model/node-model-portable';
import { camel, snake } from './names.ts';
import { defaultPlaceOf, HOST_NAMESPACES, namesOnly, type Vocabulary } from './vocabulary.ts';
import type { GrammarDiagnostic } from '@semmetree/model/diagnostics';
import { type GrammarInput, type GrammarRoutes, capturedKinds, concreteKinds, containerCaptureSlot, containerSlots, declaredContainerKinds, formsOf, guaranteedBy, holdsContainer, isLayout, modelNode, readsList, resolveRoutes, slotFor, spelledMemberText, uncapturedKinds, uncapturedKindsText, unenteredForms, unreadClaims, unreadClaimText } from './routes.ts';

interface Resolution {
	readonly tokens: readonly string[];
	readonly list: boolean;
	readonly scalar: boolean;
}

export interface SlotFacts {
	readonly kinds: Set<string>;
	optional: boolean;
	multiple: boolean;
	scalar: boolean;
	readonly grammars: Set<string>;
}

export interface Refinement {
	readonly parent: string;
	readonly literals: Map<string, Set<string>>;
}

function unknownPredicates(inputs: readonly GrammarInput[]): string[] {
	const out = new Set<string>();
	for (const input of inputs)
		for (const claim of input.bindings.claims)
			for (const predicate of claim.predicates)
				if (!KNOWN_PREDICATE_OPERATORS.has(predicate.operator))
					out.add(
						`${input.grammar}: #${predicate.operator}?${predicate.capture === null ? '' : ` on @${predicate.capture}`} (${claim.vocab})`
					);
	return [...out].sort();
}

function wildcardUnrouted(
	inputs: readonly GrammarInput[],
	routesOf: (grammar: string) => GrammarRoutes | undefined,
	slots: ReadonlyMap<string, ReadonlyMap<string, SlotFacts>>
): string[] {
	const out = new Set<string>();
	for (const input of inputs) {
		const routes = routesOf(input.grammar);
		for (const [kind, entries] of routes?.readEntries ?? []) {
			const routed = new Set((routes?.slots.get(kind) ?? []).map((m) => m.name));
			for (const { claim, claimed, vocab } of entries) {
				if (claim.kind !== WILDCARD) continue;
				const missing = [...(slots.get(vocab) ?? [])].filter(([name, f]) => !f.optional && !routed.has(name)).map(([name]) => name);
				if (missing.length > 0) out.add(`${input.grammar}: ${claimed} as ${vocab} has no route for ${missing.join(', ')}`);
			}
		}
	}
	return [...out].sort();
}

function wildcardContainers(inputs: readonly GrammarInput[], routesOf: (grammar: string) => GrammarRoutes | undefined): string[] {
	const out: string[] = [];
	for (const input of inputs) {
		const declared = declaredContainerKinds(input.model, input.bindings.containers);
		for (const [kind, entries] of routesOf(input.grammar)?.readEntries ?? []) {
			const lands = modelNode(input.model, kind)?.modelType === 'list' ? 'list' : declared.has(kind) ? 'container' : undefined;
			if (lands === undefined) continue;
			for (const { claim } of entries) {
				if (claim.kind !== WILDCARD) continue;
				const at = claim.field === null ? '' : `${claim.field}: `;
				out.push(`${input.grammar}: (${claim.within[0]} ${at}(_) @${claim.vocab}) lands on ${lands} ${kind}`);
			}
		}
	}
	return out.sort();
}

export interface Derivation {
	readonly grammars: readonly string[];
	readonly allvocab: Set<string>;
	readonly prefixes: Set<string>;
	readonly claimers: Map<string, Set<string>>;
	readonly contentDerived: Map<string, Set<string>>;
	readonly refinements: Map<string, Refinement>;
	readonly holes: Map<string, Map<string, string>>;
	readonly slots: Map<string, Map<string, SlotFacts>>;
	readonly cycles: readonly string[];
	readonly untargeted: readonly string[];
	readonly uncaptured: readonly string[];
	readonly unmapped: Map<string, number>;
	readonly unknownPredicates: readonly string[];
	readonly wildcardContainers: readonly string[];
	readonly wildcardUnrouted: readonly string[];
	readonly unenteredForms: readonly string[];
	readonly unreadClaims: readonly string[];
	readonly uncapturedKinds: readonly string[];
	readonly stoppedReads: readonly string[];
}

const unmappedToken = (grammar: string, kind: string): string => `<${grammar}:${kind}>`;

const facts = (): SlotFacts => ({
	kinds: new Set(),
	optional: false,
	multiple: false,
	scalar: false,
	grammars: new Set()
});

const isVocabularyKind = (token: string): boolean =>
	!token.startsWith('<') && !token.startsWith('text:') && !token.startsWith('literal:') && token !== 'boolean';

const scalarOf = (tokens: readonly string[]): Resolution => ({ tokens, list: false, scalar: tokens.length > 0 });

function collect(
	input: GrammarInput,
	allvocab: Set<string>,
	contentDerived: Map<string, Set<string>>,
	holes: Map<string, Map<string, string>>
): void {
	for (const template of input.bindings.templates) {
		for (const v of template.vocabs) {
			const h = holes.get(v) ?? new Map<string, string>();
			h.set(camel(template.target), `\`${template.template}\``);
			for (const hole of template.holes) h.set(camel(hole), 'string');
			holes.set(v, h);
		}
	}
	for (const claim of input.bindings.claims) {
		if (namesOnly(input.vocabulary, claim)) continue;
		allvocab.add(claim.vocab);
		if (claim.predicates.length > 0)
			(contentDerived.get(claim.vocab) ?? contentDerived.set(claim.vocab, new Set<string>()).get(claim.vocab))?.add(
				input.grammar
			);
	}
}

const KEY_SEPARATOR = '\u0000';

function inclusionKey(grammar: string, kind: string): string {
	return `${grammar}${KEY_SEPARATOR}${kind}`;
}

export function inclusionCycles(inclusion: ReadonlyMap<string, ReadonlySet<string>>): string[] {
	const grammarOf = (key: string): string => key.slice(0, key.indexOf(KEY_SEPARATOR));
	const edges = (key: string): string[] =>
		[...(inclusion.get(key) ?? [])].map((to) => inclusionKey(grammarOf(key), to)).filter((to) => inclusion.has(to));
	const index = new Map<string, number>();
	const low = new Map<string, number>();
	const stack: string[] = [];
	const onStack = new Set<string>();
	const cycles: string[] = [];
	let counter = 0;
	const visit = (key: string): void => {
		index.set(key, counter);
		low.set(key, counter);
		counter += 1;
		stack.push(key);
		onStack.add(key);
		for (const to of edges(key)) {
			if (!index.has(to)) {
				visit(to);
				low.set(key, Math.min(low.get(key)!, low.get(to)!));
			} else if (onStack.has(to)) low.set(key, Math.min(low.get(key)!, index.get(to)!));
		}
		if (low.get(key) !== index.get(key)) return;
		const component: string[] = [];
		for (let member = stack.pop()!; ; member = stack.pop()!) {
			onStack.delete(member);
			component.push(member);
			if (member === key) break;
		}
		if (component.length < 2) return;
		const grammar = grammarOf(key);
		const kinds = component.map((m) => m.slice(grammar.length + 1)).sort();
		cycles.push(`${grammar}: ${kinds.join(' <-> ')}`);
	};
	for (const key of inclusion.keys()) if (!index.has(key)) visit(key);
	return cycles.sort();
}

const addsSlots = (vocabulary: Vocabulary, path: string): boolean => {
	const kind = vocabulary.kinds.get(path);
	if (kind === undefined) return false;
	const inherited = kind.parent === undefined ? new Map<string, unknown>() : vocabulary.slots(kind.parent);
	return [...kind.own].some(([name, slot]) => !slot.modifier && !inherited.has(name));
};

export function derive(inputs: readonly GrammarInput[]): Derivation {
	const allvocab = new Set<string>();
	const contentDerived = new Map<string, Set<string>>();
	const holes = new Map<string, Map<string, string>>();
	const routed = new Map<string, GrammarRoutes>();
	const unentered: string[] = [];
	const unread: string[] = [];
	const lostKinds: string[] = [];
	const stoppedReads: string[] = [];
	for (const input of inputs) {
		collect(input, allvocab, contentDerived, holes);
		const routes = resolveRoutes(input);
		routed.set(input.grammar, routes);
		unentered.push(...unenteredForms(input, routes));
		unread.push(...unreadClaims(routes).map(({ kind, vocab, claim }) => `${input.grammar}: ${vocab}: ${unreadClaimText({ kind, holder: claim.within[0]!, line: claim.line })}`));
		lostKinds.push(...uncapturedKinds(input, routes).map(({ entry, ...lost }) => `${input.grammar}: ${entry.vocab}: ${uncapturedKindsText({ ...lost, line: entry.claim.line })}`));
		stoppedReads.push(...routes.stopped.map((s) => `${input.grammar}: ${s.kind} @${s.vocab}`));
	}
	const routesOf = (g: string): GrammarRoutes | undefined => routed.get(g);
	const vocabOf = (g: string): ReadonlyMap<string, string> => routesOf(g)?.vocabOf ?? new Map<string, string>();

	const unclaimedOf = new Map(
		inputs.map((input) => [input.grammar, new Set(input.bindings.unclaimed.map((u) => u.kind))])
	);
	const placedClaims = new Map(
		inputs.map((input) => [
			input.grammar,
			input.bindings.claims.flatMap((c) =>
				c.kind !== null && c.predicates.length === 0 && c.within.length > 0
					? [{ kind: c.kind, vocab: c.vocab, chain: [...c.within].reverse() }]
					: []
			)
		])
	);
	const placed = (input: GrammarInput, k: string, context: readonly string[]): string | undefined => {
		if (context.length < 2) return undefined;
		for (const claim of placedClaims.get(input.grammar) ?? []) {
			if (claim.kind !== k && claim.kind !== WILDCARD) continue;
			const offset = context.length - claim.chain.length;
			if (offset >= 0 && claim.chain.every((kind, i) => kind === WILDCARD || kind === context[offset + i]))
				return claim.vocab;
		}
		return undefined;
	};
	const refiningVocabs = (g: string, kind: string): readonly string[] => [
		...new Set((routesOf(g)?.readEntries.get(kind) ?? []).filter((entry) => entry.claim.toplevel).map((entry) => entry.vocab))
	];
	const directVocab = (input: GrammarInput, k: string, context: readonly string[]): string | undefined =>
		placed(input, k, context) ?? vocabOf(input.grammar).get(k);

	const claimedPathsOf = (g: string): readonly string[] => [
		...vocabOf(g).values(),
		...[...(routesOf(g)?.containers ?? new Map())].flatMap(([kind, container]) => (container.refined === true ? refiningVocabs(g, kind) : []))
	];
	const derivedSuper = new Map<string, readonly string[] | null>();
	const inclusion = new Map<string, Set<string>>();
	const supertypeKind = (
		input: GrammarInput,
		sk: string,
		seen: readonly string[],
		context: readonly string[]
	): readonly string[] | null => {
		const inclusionAt = inclusionKey(input.grammar, sk);
		const memoKey = context.length < 2 ? inclusionAt : `${inclusionAt}${KEY_SEPARATOR}${context.join('/')}`;
		const memo = derivedSuper.get(memoKey);
		if (memo !== undefined) return memo;
		const subtypes = modelNode(input.model, sk)?.subtypes ?? [];
		if (subtypes.length === 0 || seen.includes(sk)) return null;
		const vs: (readonly string[])[] = [];
		let voters = 0;
		for (const m of subtypes) {
			const direct = directVocab(input, m, context);
			const nested = direct === undefined && (modelNode(input.model, m)?.subtypes.length ?? 0) > 0;
			const tokens = direct === undefined && !nested ? resolveKind(input, m, context).tokens : [];
			if (tokens.length > 0 && tokens.every((token) => token.startsWith('literal:'))) continue;
			voters += 1;
			const v = direct !== undefined ? [direct] : nested ? supertypeKind(input, m, [...seen, sk], context) : tokens.filter(isVocabularyKind);
			if (v && v.length > 0) vs.push(v);
		}
		const flat = vs.flat();
		if (flat.length === 0 || vs.length < Math.max(Math.min(2, voters), Math.floor(voters / 2))) {
			derivedSuper.set(memoKey, null);
			return null;
		}
		const byns = new Map<string, Set<string>>();
		for (const v of flat) {
			const ns = v.split('.')[0] ?? v;
			(byns.get(ns) ?? byns.set(ns, new Set<string>()).get(ns))?.add(v);
		}
		const parts: string[] = [];
		for (const [ns, ps] of byns) {
			const claimedInNs = new Set(claimedPathsOf(input.grammar).filter((x) => x === ns || x.startsWith(`${ns}.`)));
			const cover = ps.size / Math.max(1, claimedInNs.size);
			if (cover >= 1) parts.push(ns);
			else parts.push(...[...ps].sort());
		}
		const inc = inclusion.get(inclusionAt) ?? inclusion.set(inclusionAt, new Set<string>()).get(inclusionAt);
		for (const p of parts) if (!p.includes('.') && p !== sk) inc?.add(p);
		derivedSuper.set(memoKey, parts);
		return parts;
	};

	const resolveKind = (input: GrammarInput, k: string, context: readonly string[]): Resolution => {
		const g = input.grammar;
		const direct = directVocab(input, k, context);
		if (direct !== undefined) return scalarOf([direct]);
		if (unclaimedOf.get(g)?.has(k)) return scalarOf([]);
		const node = modelNode(input.model, k);
		if (input.textTokens.has(k) && node?.pattern != null) return scalarOf([`text:${node.pattern}`]);
		if (node?.modelType === 'enum') return scalarOf(node.enumMembers.map((m) => `text:${m.text}`));
		if (isFixedText(node)) return scalarOf([`literal:${k}`]);
		const container = node !== undefined && !context.includes(node.kind) ? (routesOf(g)?.containers.get(node.kind) ?? null) : null;
		if (node !== undefined && container !== null) {
			const inner = [...context, node.kind];
			const claimed = container.refined === true ? refiningVocabs(g, node.kind) : [];
			const texts = container.terminals.map((t) => `text:${t}`);
			const parts = container.kinds.map((element) => resolveKind(input, element, inner));
			return {
				tokens: [...claimed, ...texts, ...parts.flatMap((p) => p.tokens)],
				list: container.list || parts.some((p) => p.list),
				scalar: !container.list && (claimed.length > 0 || texts.length > 0 || parts.some((p) => p.scalar))
			};
		}
		if (node && node.subtypes.length > 0) {
			const parts = supertypeKind(input, k, [], context);
			if (parts) return scalarOf(parts);
		}
		return scalarOf([unmappedToken(g, k)]);
	};
	const slotResolution = (input: GrammarInput, owner: string, slot: ModelSlot): Resolution => {
		if (slot.storage === 'boolean') return scalarOf(['boolean']);
		if (slot.storage === 'count') return scalarOf(['number']);
		const tokens = slot.terminals.map((t) => `text:${t}`);
		let list = false;
		let scalar = slot.terminals.length > 0;
		for (const k of slot.kinds) {
			const resolved = resolveKind(input, k, [owner]);
			tokens.push(...resolved.tokens);
			list ||= resolved.list;
			scalar ||= resolved.scalar;
		}
		return { tokens, list, scalar };
	};

	const refinements = new Map<string, Refinement>();
	const slotsByLevel = new Map<string, Map<string, SlotFacts>>();
	const claimers = new Map<string, Set<string>>();
	const slotFactsOf = (v: string, cm: string): SlotFacts => {
		const m = slotsByLevel.get(v) ?? slotsByLevel.set(v, new Map<string, SlotFacts>()).get(v);
		const f = m?.get(cm) ?? facts();
		m?.set(cm, f);
		return f;
	};
	const readFrom = new Map<string, Set<string>>();
	const carriedBy = new Map<string, Set<string>>();
	const tally = (map: Map<string, Set<string>>, key: string, kind: string): void => {
		(map.get(key) ?? map.set(key, new Set<string>()).get(key))?.add(kind);
	};
	for (const input of inputs) {
		const routes = routesOf(input.grammar);
		if (!routes) continue;
		for (const [gk, entries] of routes.readEntries) {
			for (const entry of [...entries].sort((a, b) => a.index - b.index)) {
				const { vocab } = entry;
				(claimers.get(vocab) ?? claimers.set(vocab, new Set<string>()).get(vocab))?.add(input.grammar);
				if (entry.claim.kind === WILDCARD || entry.claim.predicates.length > 0) continue;
				if (entry.claimed !== gk && vocabOf(input.grammar).get(gk) !== vocab) continue;
				if (entry.pins.length > 0 && !addsSlots(input.vocabulary, vocab)) {
					const parent = vocabOf(input.grammar).get(gk);
					if (parent !== undefined && parent !== vocab) {
						const refinement =
							refinements.get(vocab) ??
							refinements.set(vocab, { parent, literals: new Map<string, Set<string>>() }).get(vocab);
						for (const pin of entry.pins)
							(refinement?.literals.get(pin.name) ?? refinement?.literals.set(pin.name, new Set<string>()).get(pin.name))?.add(pin.text);
						continue;
					}
				}
				const node = modelNode(input.model, gk);
				if (!node) continue;
				if (node.modelType !== 'supertype') tally(readFrom, `${vocab}${KEY_SEPARATOR}${input.grammar}`, gk);
				const guaranteed = guaranteedBy(input.model, entry);
				for (const route of entry.slots) {
					const f = slotFactsOf(vocab, route.name);
					tally(carriedBy, `${vocab}${KEY_SEPARATOR}${input.grammar}${KEY_SEPARATOR}${route.name}`, gk);
					if (route.route === 'slot') {
						const held = concreteKinds(input.model, route.slot.kinds);
						const tested = held.filter((k) => guaranteed.present(route.path)?.includes(k) === true);
						const resolved = slotResolution(input, gk, tested.length > 0 && tested.length < held.length ? { ...route.slot, kinds: tested } : route.slot);
						for (const t of resolved.tokens) f.kinds.add(t);
						f.optional ||= !route.slot.required;
						f.multiple ||= readsList(route, route.slot.multiple || resolved.list);
						f.scalar ||= !route.slot.multiple && resolved.scalar;
						f.grammars.add(input.grammar);
						continue;
					}
					if (route.route === 'kind') {
						const spelled = spelledMemberText(input.model, route);
						f.kinds.add(spelled === undefined ? 'boolean' : `text:${spelled}`);
						f.optional ||= spelled === undefined;
						f.scalar = true;
						f.grammars.add(input.grammar);
						continue;
					}
					const bySelector = route.route === 'nested' && capturedKinds(route) === null;
					const kinds = route.route === 'presence' || route.route === 'delimiter' ? [] : (capturedKinds(route) ?? [...(route.slot?.kinds ?? [])]);
					const multiple = route.route === 'nested' && ((bySelector && (route.slot?.multiple ?? false)) || route.multiple);
					const flag = route.route === 'presence' || route.route === 'delimiter' || (bySelector && route.slot?.storage === 'boolean');
					if (flag) f.kinds.add('boolean');
					else if (bySelector) for (const text of route.slot?.terminals ?? []) f.kinds.add(`text:${text}`);
					let list = multiple;
					let scalar = false;
					for (const k of kinds) {
						const resolved = resolveKind(input, k, [gk]);
						for (const t of resolved.tokens) f.kinds.add(t);
						list ||= resolved.list;
						scalar ||= resolved.scalar;
					}
					f.optional ||= route.route !== 'nested' || !route.multiple;
					f.multiple ||= readsList(route, list);
					f.scalar ||= !multiple && (scalar || !list);
					f.grammars.add(input.grammar);
				}
			}
		}
	}

	for (const [vocab, byName] of slotsByLevel)
		for (const [name, f] of byName)
			for (const grammar of f.grammars)
				if ((carriedBy.get(`${vocab}${KEY_SEPARATOR}${grammar}${KEY_SEPARATOR}${name}`)?.size ?? 0) < (readFrom.get(`${vocab}${KEY_SEPARATOR}${grammar}`)?.size ?? 0))
					f.optional = true;

	const untargeted: string[] = [];
	const uncaptured: string[] = [];
	for (const input of inputs) {
		for (const container of input.bindings.containers.filter((c) => holdsContainer(input.model, c))) {
			const slots = modelNode(input.model, container.kind)?.slots ?? [];
			const slotOf = (capture: ContainerCapture): ModelSlot | undefined => containerCaptureSlot(input.model, slots, capture);
			const at = `${input.grammar}:${container.pattern.line} ${container.pattern.source.replace(/\s+/g, ' ')}`;
			const dropped = container.dropped.map((selector) => slotFor(input.model, slots, selector));
			const unexplained = (container.reason ?? '').trim() === '';
			for (const slot of dropped) if (slot !== undefined && unexplained) uncaptured.push(`${at} drops ${slot.name} without a #set! reason`);
			const kept = new Set(
				input.bindings.containers
					.filter((other) => formsOf(input.model, other.kind).includes(container.kind))
					.flatMap((other) => [
						slotFor(input.model, slots, other.element),
						...other.captures.map(slotOf),
						...other.dropped.map((selector) => slotFor(input.model, slots, selector))
					])
			);
			for (const slot of slots)
				if (!kept.has(slot) && !isLayout(input, container.kind, slot))
					uncaptured.push(`${at} leaves ${slot.name} uncaptured`);
			if (container.captures.length === 0) continue;
			const resolved = containerSlots(input, container, vocabOf(input.grammar));
			const targets = new Set(resolved.targets);
			if (targets.size === 0) {
				untargeted.push(`${input.grammar}: ${container.kind} (${container.captures.map((c) => c.name).join(', ')})`);
				continue;
			}
			for (const { capture, name, slot, modifier: flag } of resolved.slots) {
				let kinds: string[];
				let multiple = false;
				if (flag) kinds = ['boolean'];
				else if (slot) {
					const resolution = slotResolution(input, container.kind, slot);
					kinds = [...resolution.tokens];
					multiple = slot.multiple || resolution.list;
				} else if (capture.kind !== null && vocabOf(input.grammar).has(capture.kind)) kinds = [vocabOf(input.grammar).get(capture.kind) ?? ''];
				else continue;
				multiple ||= capture.multiple;
				for (const t of targets) {
					const f = slotFactsOf(t, name);
					for (const k of kinds) f.kinds.add(k);
					f.optional = true;
					f.multiple ||= multiple;
					f.scalar ||= !multiple;
					f.grammars.add(input.grammar);
				}
			}
		}
	}

	const collapse = (kinds: Set<string>): void => {
		if ([...kinds].some((k) => k.startsWith('text:'))) kinds.delete('number');
		for (const ns of [...HOST_NAMESPACES, ...SUB_GRAMMARS]) {
			if (!kinds.has(ns)) continue;
			for (const k of kinds) if (k.startsWith(`${ns}.`)) kinds.delete(k);
		}
	};
	for (const m of slotsByLevel.values()) for (const f of m.values()) collapse(f.kinds);

	const prefixes = new Set<string>();
	for (const v of allvocab) {
		const parts = v.split('.');
		for (let i = 1; i < parts.length; i += 1) prefixes.add(parts.slice(0, i).join('.'));
	}
	const cycles = inclusionCycles(inclusion);
	const unmapped = new Map<string, number>();
	for (const m of slotsByLevel.values())
		for (const f of m.values())
			for (const k of f.kinds) if (k.startsWith('<')) unmapped.set(k, (unmapped.get(k) ?? 0) + 1);

	return {
		grammars: inputs.map((i) => i.grammar),
		allvocab,
		prefixes,
		claimers,
		contentDerived,
		refinements,
		holes,
		slots: slotsByLevel,
		cycles,
		untargeted: untargeted.sort(),
		uncaptured: uncaptured.sort(),
		unmapped,
		unknownPredicates: unknownPredicates(inputs),
		wildcardContainers: wildcardContainers(inputs, routesOf),
		wildcardUnrouted: wildcardUnrouted(inputs, routesOf, slotsByLevel),
		unenteredForms: unentered,
		unreadClaims: unread,
		uncapturedKinds: lostKinds,
		stoppedReads
	};
}

export function childrenOf(d: Derivation, v: string): string[] {
	const depth = v.split('.').length;
	return [...new Set([...d.allvocab, ...d.prefixes])]
		.filter((o) => o.startsWith(`${v}.`) && o.split('.').length === depth + 1)
		.sort();
}

export function claimedBeneath(d: Derivation, v: string): string[] {
	return [...d.allvocab].filter((o) => (o === v || o.startsWith(`${v}.`)) && !d.refinements.has(o)).sort();
}

export function levelSlots(d: Derivation, v: string): Map<string, SlotFacts> {
	const merged = new Map<string, SlotFacts>();
	if (d.refinements.has(v)) return merged;
	const superset = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => [...b].every((x) => a.has(x));
	const plainClaimers = (o: string): Set<string> => {
		const derivedIn = d.contentDerived.get(o) ?? new Set<string>();
		return new Set([...(d.claimers.get(o) ?? [])].filter((g) => !derivedIn.has(g)));
	};
	const requiredIn = (o: string, cm: string): boolean => {
		const own = d.slots.get(o)?.get(cm);
		return own !== undefined && !own.optional && superset(own.grammars, plainClaimers(o));
	};
	const carriers = d.slots.has(v) ? [v] : claimedBeneath(d, v);
	if (carriers.length === 0) return merged;
	const shared = [...(d.slots.get(carriers[0] ?? v)?.keys() ?? [])].filter((cm) =>
		carriers.every((o) => d.slots.get(o)?.has(cm))
	);
	const beneath = claimedBeneath(d, v);
	for (const cm of shared.sort()) {
		const m: SlotFacts = { ...facts(), scalar: false };
		for (const o of beneath) {
			const slot = d.slots.get(o)?.get(cm);
			if (!slot) continue;
			for (const k of slot.kinds) m.kinds.add(k);
			m.multiple ||= slot.multiple;
			m.scalar ||= slot.scalar;
			for (const g of slot.grammars) m.grammars.add(g);
		}
		for (const [o, r] of d.refinements) {
			if (r.parent !== v && !r.parent.startsWith(`${v}.`)) continue;
			for (const t of r.literals.get(snake(cm)) ?? r.literals.get(cm) ?? []) m.kinds.add(`text:${t}`);
			for (const g of d.claimers.get(o) ?? []) m.grammars.add(g);
		}
		m.optional = !beneath.filter((o) => plainClaimers(o).size > 0).every((o) => requiredIn(o, cm));
		merged.set(cm, m);
	}
	return merged;
}

export function undeclaredClaims(d: Derivation, vocabulary: Vocabulary): string[] {
	return [...d.allvocab]
		.filter((path) => !vocabulary.kinds.has(path))
		.map((path) => `${path}: claimed, but no vocabulary interface has this kind`)
		.sort();
}

export function undeclaredSlots(d: Derivation, vocabulary: Vocabulary): string[] {
	const undeclared = (how: string, byPath: ReadonlyMap<string, ReadonlyMap<string, unknown>>): string[] =>
		[...byPath].flatMap(([path, slots]) =>
			vocabulary.kinds.has(path)
				? [...slots.keys()].filter((slot) => !vocabulary.slots(path).has(slot)).map((slot) => `${path}.${slot}: ${how}, but its interface does not declare it`)
				: []
		);
	return [...undeclared('routed', d.slots), ...undeclared('templated', d.holes)].sort();
}

function partlyNamed({ bindings: { claims }, vocabulary }: Pick<GrammarInput, 'bindings' | 'vocabulary'>): string[] {
	const partly = (claim: ClaimFact): boolean => claim.kind === null || !claim.toplevel || claim.absent.length > 0 || claimTests(claim) > 0;
	return claims
		.filter((claim) => namesOnly(vocabulary, claim) && partly(claim))
		.map(({ vocab, named, kind, line }) => `${named}: bindings.scm line ${line} claims only some of the nodes of ${kind ?? 'a kind'} as it, and an alias of a namespace names a whole kind; claim those beneath ${vocab}`);
}

export function vocabularyDisagreements(d: Derivation, vocabulary: Vocabulary): string[] {
	return [...undeclaredClaims(d, vocabulary), ...undeclaredSlots(d, vocabulary)].sort();
}

export function vocabularyDiagnostics(input: GrammarInput): GrammarDiagnostic[] {
	const d = derive([input]);
	const diagnostic =
		(canProceed: boolean) =>
		(message: string): GrammarDiagnostic => ({
			scope: 'grammar',
			grammar: input.grammar,
			code: 'vocabulary-disagreement',
			severity: canProceed ? 'warning' : 'error',
			canProceed,
			message
		});
	return [...[...undeclaredClaims(d, input.vocabulary), ...partlyNamed(input)].map(diagnostic(false)), ...undeclaredSlots(d, input.vocabulary).map(diagnostic(true)), ...placeDiagnostics(input)];
}

export function placeDiagnostics({ grammar, bindings, vocabulary }: Pick<GrammarInput, 'grammar' | 'bindings' | 'vocabulary'>): GrammarDiagnostic[] {
	const refused = (code: string, path: string, message: string): GrammarDiagnostic => ({ scope: 'grammar', grammar, code, severity: 'fail', canProceed: false, message: `bindings.scm${message}`, details: { path } });
	return [...Map.groupBy(bindings.claims, ({ vocab }) => vocab)].flatMap(([path, claims]) => {
		const kinds = [...new Set(claims.map(({ kind }) => kind))];
		const named = claims.filter(({ place }) => place !== undefined);
		if (kinds.length === 1) return named.slice(0, 1).map(({ kind, place, line }) => refused('place-alone', path, ` line ${line}: ${kind} names its form ${place}, and no other kind claims ${path}; a name tells the kinds of one path apart`));
		const repeated = named.flatMap((claim, i) => {
			const first = named.slice(0, i).find(({ kind, place }) => place === claim.place && kind !== claim.kind);
			return first === undefined ? [] : [refused('place-repeated', path, ` line ${claim.line}: ${claim.kind} names its form of ${path} ${claim.place}, which line ${first.line} names ${first.kind}`)];
		});
		const expected = defaultPlaceOf(vocabulary, path);
		if (expected === undefined || named.some(({ place }) => place === expected)) return repeated;
		const held = kinds.map((kind) => kind ?? 'a token');
		return [...repeated, refused('default-form-unclaimed', path, `: ${held.slice(0, -1).join(', ')} and ${held.at(-1)} claim ${path}, which builds its form ${expected} on its own, and ${held.length === 2 ? 'neither' : 'none of them'} has that name; end the claim of one in .${expected}`)];
	});
}

export type Scalar = 'string' | 'boolean' | 'number';
