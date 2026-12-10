import { rustStringLiteral } from '../util/string-literal.ts';
import { NO_KINDS, SEPARATING_KINDS, TIGHT_KINDS, breakingKindsOfText, layoutKindsOfText } from '../compiler/model/layout-kinds.ts';
import { isDepthText, DEDENT_TEXT, INDENT_TEXT, DEPTH_BREAK } from '../dsl/primitives/spacing.ts';
import type { JoinArm } from '../compiler/model/join-seams/index.ts';

export function isWhitespaceOnly(text: string): boolean {
	return text.trim() === '';
}

export interface TextNode {
	readonly kind: 'text';
	readonly text: string;
	readonly join?: JoinArm;
}

export interface SlotNode {
	readonly kind: 'slot';
	readonly name: string;
	readonly join?: JoinArm;
}

export interface SpaceNode {
	readonly kind: 'space';
}

export interface AdjacentNode {
	readonly kind: 'adjacent';
}

export interface SeamNode {
	readonly kind: 'seam';
	readonly field: string;
}

export interface WordSeamNode {
	readonly kind: 'wordSeam';
}

export interface IndentNode {
	readonly kind: 'indent';
}

export interface DedentNode {
	readonly kind: 'dedent';
}

export interface TokenSeamNode {
	readonly kind: 'tokenSeam';
	readonly text: string;
	readonly lexeme?: true;
}

export interface IfArm {
	readonly test: string;
	/** When present, the arm also asks that the slot's value be one of these
	 *  kinds (a supertype names its members): a literal that only some arms
	 *  of a choice put beside the slot is printed under such a gate. */
	readonly kinds?: readonly string[];
	readonly or?: readonly string[];
	readonly requires?: readonly string[];
	readonly body: Body;
}

export function armTests(arm: IfArm): readonly string[] {
	return arm.or === undefined ? [arm.test] : [arm.test, ...arm.or];
}

export interface IfNode {
	readonly kind: 'if';
	/** The gate holds a padding seam beside its slot, so it also stays open for inner trivia at the slot's gap. */
	readonly padded?: true;
	readonly arms: readonly IfArm[];
	readonly fallback: Body | undefined;
	readonly fallbackRequires?: readonly string[];
}

export interface RepeatNode {
	readonly kind: 'repeat';
	readonly test: string;
	readonly body: Body;
}

export type BodyNode =
	| TextNode
	| SlotNode
	| RepeatNode
	| SpaceNode
	| AdjacentNode
	| SeamNode
	| IfNode
	| IndentNode
	| DedentNode
	| TokenSeamNode
	| WordSeamNode;
export type Body = readonly BodyNode[];

export const EMPTY: Body = [];
export const SPACE: Body = [{ kind: 'space' }];
export const ADJACENT: Body = [{ kind: 'adjacent' }];
export const INDENT: Body = [{ kind: 'indent' }];
export const DEDENT: Body = [{ kind: 'dedent' }];

export function text(value: string): Body {
	return value === '' ? EMPTY : [{ kind: 'text', text: value }];
}

export function tokenSeam(text: string, lexeme = false): Body {
	return [lexeme ? { kind: 'tokenSeam', text, lexeme } : { kind: 'tokenSeam', text }];
}

export function literalBody(value: string, lexeme = false): Body {
	if (isDepthText(value)) return value === INDENT_TEXT ? INDENT : DEDENT;
	return isWhitespaceOnly(value) ? tokenSeam(value, lexeme) : text(value);
}

export function slot(name: string): Body {
	return [{ kind: 'slot', name }];
}

export function seam(field: string): Body {
	return [{ kind: 'seam', field }];
}

export function repeat(test: string, body: Body): Body {
	return [{ kind: 'repeat', test, body }];
}

export function gate(test: string, body: Body): Body {
	return [{ kind: 'if', arms: [{ test, body }], fallback: undefined }];
}

export function branches(arms: readonly IfArm[], fallback: Body | undefined): Body {
	return [{ kind: 'if', arms, fallback }];
}

function isBareSlotGate(node: BodyNode): node is IfNode & { readonly arms: readonly [IfArm] } {
	if (node.kind !== 'if' || node.fallback !== undefined || node.arms.length !== 1) return false;
	const arm = node.arms[0]!;
	const only = arm.body.length === 1 ? arm.body[0]! : undefined;
	return arm.kinds === undefined && arm.or === undefined && only?.kind === 'slot' && only.name === arm.test;
}

export const WORD_SEAM: Body = [{ kind: 'wordSeam' }];

export function gateKeywordSlotSeams(body: Body, keywordKindsOf: (slot: string) => readonly string[] | undefined): Body {
	const out: BodyNode[] = [];
	for (let i = 0; i < body.length; i++) {
		const node = body[i]!;
		if (node.kind === 'if') {
			out.push({
				...node,
				arms: node.arms.map((arm) => ({ ...arm, body: gateKeywordSlotSeams(arm.body, keywordKindsOf) })),
				fallback: node.fallback === undefined ? undefined : gateKeywordSlotSeams(node.fallback, keywordKindsOf)
			});
			continue;
		}
		const prev = out[out.length - 1];
		const next = body[i + 1];
		const slotName =
			node.kind !== 'seam'
				? undefined
				: prev?.kind === 'slot' && node.field === `${prev.name}_after`
					? prev.name
					: next?.kind === 'slot' && node.field === `${next.name}_before`
						? next.name
						: undefined;
		const kinds = slotName === undefined ? undefined : keywordKindsOf(slotName);
		if (slotName === undefined || kinds === undefined) {
			out.push(node);
			continue;
		}
		out.push(...branches([{ test: slotName, kinds, body: WORD_SEAM }], [node]));
	}
	return out;
}

export function gateOptionalSlotSeams(
	body: Body,
	seamNamesOf: (slot: string) => readonly string[],
	isPaddingSeam: (field: string) => boolean = () => false
): Body {
	const out: BodyNode[] = [];
	for (let i = 0; i < body.length; i++) {
		const node = body[i]!;
		if (node.kind === 'if') {
			const arms = node.arms.map((arm) => ({ ...arm, body: gateOptionalSlotSeams(arm.body, seamNamesOf, isPaddingSeam) }));
			const fallback = node.fallback === undefined ? undefined : gateOptionalSlotSeams(node.fallback, seamNamesOf, isPaddingSeam);
			const folded: IfNode = { ...node, arms, fallback };
			if (isBareSlotGate(folded)) {
				const test = folded.arms[0].test;
				const prev = out[out.length - 1];
				const next = body[i + 1];
				const names = seamNamesOf(test);
				const before = prev?.kind === 'seam' && (names.some((name) => prev.field === `${name}_before`) || isPaddingSeam(prev.field)) ? prev : undefined;
				const after = next?.kind === 'seam' && (names.some((name) => next.field === `${name}_after`) || isPaddingSeam(next.field)) ? next : undefined;
				const padded = (before !== undefined && isPaddingSeam(before.field)) || (after !== undefined && isPaddingSeam(after.field));
				if (before !== undefined || after !== undefined) {
					if (before !== undefined) out.pop();
					if (after !== undefined) i++;
					out.push({
						...folded,
						...(padded ? { padded: true as const } : {}),
						arms: [{ ...folded.arms[0], body: [...(before === undefined ? [] : [before]), ...folded.arms[0].body, ...(after === undefined ? [] : [after])] }]
					});
					continue;
				}
			}
			out.push(folded);
			continue;
		}
		if (node.kind === 'repeat') {
			const prev = out[out.length - 1];
			const next = body[i + 1];
			const names = seamNamesOf(node.test);
			const before = prev?.kind === 'seam' && names.some((name) => prev.field === `${name}_before`) ? prev : undefined;
			const after = next?.kind === 'seam' && names.some((name) => next.field === `${name}_after`) ? next : undefined;
			if (before !== undefined) out.pop();
			if (after !== undefined) i++;
			out.push({ ...node, body: [...(before === undefined ? [] : [before]), ...node.body, ...(after === undefined ? [] : [after])] });
			continue;
		}
		out.push(node);
	}
	return out;
}

export function dropSlotSeams(body: Body, seamFieldsOf: (slot: string) => ReadonlySet<string>): Body {
	return body.map((node) => {
		if (node.kind !== 'if') return node;
		const arms = node.arms.map((arm) => {
			const owned = arm.kinds === undefined ? new Set(armTests(arm).flatMap((test) => [...seamFieldsOf(test)])) : new Set<string>();
			return { ...arm, body: dropSlotSeams(arm.body.filter((inner) => !(inner.kind === 'seam' && owned.has(inner.field))), seamFieldsOf) };
		});
		return { ...node, arms, ...(node.fallback === undefined ? {} : { fallback: dropSlotSeams(node.fallback, seamFieldsOf) }) };
	});
}

export function concat(...bodies: readonly Body[]): Body {
	const out: BodyNode[] = [];
	for (const body of bodies) {
		for (const node of body) {
			const prev = out[out.length - 1];
			if (prev?.kind === 'text' && node.kind === 'text') {
				const join = armOf(prev.join?.previous === true, node.join?.next === true);
				out[out.length - 1] = join === undefined ? { kind: 'text', text: prev.text + node.text } : { kind: 'text', text: prev.text + node.text, join };
				continue;
			}
			out.push(node);
		}
	}
	return out;
}

function opensAsExpression(node: BodyNode): boolean {
	return node.kind === 'slot' || node.kind === 'seam' || node.kind === 'indent' || node.kind === 'dedent' || node.kind === 'tokenSeam';
}

export function adjacentInto(body: Body): Body {
	const out: BodyNode[] = [];
	for (const node of body) {
		const previous = out.at(-1);
		const seamed = previous?.kind === 'seam' || previous?.kind === 'tokenSeam';
		if (node.kind === 'if') {
			out.push({
				...node,
				arms: node.arms.map((arm) => ({ ...arm, body: adjacentInto(arm.body) })),
				fallback: node.fallback === undefined ? undefined : adjacentInto(node.fallback)
			});
		} else if (node.kind === 'slot' || node.kind === 'text') {
			out.push(...(seamed ? [node] : [{ kind: 'adjacent' } as const, node]));
		} else {
			out.push(node);
		}
	}
	return out;
}

export function isExpression(body: Body): boolean {
	return body.length > 0 && opensAsExpression(body[0]!) && opensAsExpression(body[body.length - 1]!);
}

const ADJACENT_EDGE = '\u{FFFE}';

export const DYNAMIC_EDGE = '\u{FFFD}';

export const MARKER_EDGE = '\u{FFFC}';

export function edgeChar(body: Body, side: 'starts' | 'ends'): string {
	const node = side === 'starts' ? body[0] : body[body.length - 1];
	if (node === undefined) return '';
	switch (node.kind) {
		case 'text':
			return side === 'starts' ? node.text[0]! : node.text[node.text.length - 1]!;
		case 'slot':
		case 'if':
		case 'repeat':
			return DYNAMIC_EDGE;
		case 'seam':
		case 'wordSeam':
		case 'indent':
		case 'dedent':
		case 'tokenSeam':
			return MARKER_EDGE;
		case 'space':
			return ' ';
		case 'adjacent':
			return ADJACENT_EDGE;
		default: {
			const _exhaustive: never = node;
			throw new Error(`edgeChar: unhandled node ${(_exhaustive as BodyNode).kind}`);
		}
	}
}

function armOf(previous: boolean, next: boolean): JoinArm | undefined {
	return previous || next ? { previous, next } : undefined;
}

function sameArm(a: JoinArm | undefined, b: JoinArm | undefined): boolean {
	return (a?.previous === true) === (b?.previous === true) && (a?.next === true) === (b?.next === true);
}

function armed<N extends TextNode | SlotNode>(node: N, arm: JoinArm): N {
	const join = armOf(arm.previous || node.join?.previous === true, arm.next || node.join?.next === true)!;
	return { ...node, join };
}

export function withJoinArm(body: Body, arm: JoinArm): Body {
	if (!arm.previous && !arm.next) return body;
	const at = body.findIndex((node) => node.kind === 'text' || node.kind === 'slot' || node.kind === 'if');
	if (at < 0) return body;
	const node = body[at]!;
	const replaced: BodyNode =
		node.kind === 'if'
			? { ...node, arms: node.arms.map((branch) => ({ ...branch, body: withJoinArm(branch.body, arm) })), fallback: node.fallback === undefined ? undefined : withJoinArm(node.fallback, arm) }
			: armed(node as TextNode | SlotNode, arm);
	return [...body.slice(0, at), replaced, ...body.slice(at + 1)];
}

export function equalBodies(a: Body, b: Body): boolean {
	return a.length === b.length && a.every((node, i) => equalNodes(node, b[i]!));
}

function equalNodes(a: BodyNode, b: BodyNode): boolean {
	if (a.kind !== b.kind) return false;
	switch (a.kind) {
		case 'text':
			return a.text === (b as TextNode).text && sameArm(a.join, (b as TextNode).join);
		case 'tokenSeam':
			return a.text === (b as TokenSeamNode).text && a.lexeme === (b as TokenSeamNode).lexeme;
		case 'slot':
			return a.name === (b as SlotNode).name && sameArm(a.join, (b as SlotNode).join);
		case 'seam':
			return a.field === (b as SeamNode).field;
		case 'repeat':
			return a.test === (b as RepeatNode).test && equalBodies(a.body, (b as RepeatNode).body);
		case 'space':
		case 'adjacent':
		case 'wordSeam':
		case 'indent':
		case 'dedent':
			return true;
		case 'if': {
			const other = b as IfNode;
			if (a.arms.length !== other.arms.length) return false;
			const sameNames = (x: readonly string[] | undefined, y: readonly string[] | undefined): boolean =>
				x === undefined || y === undefined ? x === y : x.length === y.length && x.every((k, i) => k === y[i]);
			if (
				!a.arms.every(
					(arm, i) =>
						arm.test === other.arms[i]!.test &&
						sameNames(arm.kinds, other.arms[i]!.kinds) &&
						sameNames(arm.or, other.arms[i]!.or) &&
						equalBodies(arm.body, other.arms[i]!.body)
				)
			) {
				return false;
			}
			if (a.fallback === undefined || other.fallback === undefined) return a.fallback === other.fallback;
			return equalBodies(a.fallback, other.fallback);
		}
		default: {
			const _exhaustive: never = a;
			throw new Error(`equalNodes: unhandled node ${(_exhaustive as BodyNode).kind}`);
		}
	}
}

export function refersTo(body: Body, name: string): boolean {
	return body.some((node) => {
		switch (node.kind) {
			case 'slot':
				return node.name === name;
			case 'if':
				return node.arms.some((arm) => refersTo(arm.body, name)) || (node.fallback !== undefined && refersTo(node.fallback, name));
			default:
				return false;
		}
	});
}

export function writesText(body: Body): boolean {
	return body.some((node) => {
		switch (node.kind) {
			case 'text':
				return !isWhitespaceOnly(node.text);
			case 'repeat':
				return writesText(node.body);
			case 'if':
				return node.arms.some((arm) => writesText(arm.body)) || (node.fallback !== undefined && writesText(node.fallback));
			default:
				return false;
		}
	});
}

export function writesTokenSeam(body: Body, text: string): boolean {
	return body.some((node) => {
		switch (node.kind) {
			case 'tokenSeam':
				return node.text === text;
			case 'repeat':
				return writesTokenSeam(node.body, text);
			case 'if':
				return node.arms.some((arm) => writesTokenSeam(arm.body, text)) || (node.fallback !== undefined && writesTokenSeam(node.fallback, text));
			default:
				return false;
		}
	});
}

export function mentions(body: Body, name: string): boolean {
	const word = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
	return body.some((node) => {
		switch (node.kind) {
			case 'text':
				return word.test(node.text);
			case 'slot':
				return node.name === name;
			case 'repeat':
				return node.test === name || mentions(node.body, name);
			case 'if':
				return (
					node.arms.some((arm) => armTests(arm).includes(name) || mentions(arm.body, name)) ||
					(node.fallback !== undefined && mentions(node.fallback, name))
				);
			default:
				return false;
		}
	});
}

const EXPRESSION_OVERHEAD = '{{  }}'.length;
const IF_OPEN = '{% if  | isPresent %}'.length;
const ELIF_OPEN = '{% elif  | isPresent %}'.length;
const ELSE_OPEN = '{% else %}'.length;
const IF_CLOSE = '{% endif %}'.length;

export function weight(body: Body): number {
	let total = 0;
	for (const node of body) {
		switch (node.kind) {
			case 'text':
				total += node.text.length;
				break;
			case 'slot':
				total += node.name.length + EXPRESSION_OVERHEAD;
				break;
			case 'seam':
				total += node.field.length + EXPRESSION_OVERHEAD;
				break;
			case 'space':
			case 'adjacent':
			case 'wordSeam':
				total += 1;
				break;
			case 'indent':
				total += 2;
				break;
			case 'dedent':
				total += 1;
				break;
			case 'tokenSeam':
				total += node.text.length + 1;
				break;
			case 'repeat':
				total += IF_OPEN + node.test.length + weight(node.body) + IF_CLOSE;
				break;
			case 'if':
				node.arms.forEach((arm, i) => {
					total += (i === 0 ? IF_OPEN : ELIF_OPEN) + armTests(arm).join(' || ').length + weight(arm.body);
				});
				if (node.fallback !== undefined) total += ELSE_OPEN + weight(node.fallback);
				total += IF_CLOSE;
				break;
			default: {
				const _exhaustive: never = node;
				throw new Error(`weight: unhandled node ${(_exhaustive as BodyNode).kind}`);
			}
		}
	}
	return total;
}

export interface BodyReferences {
	readonly tests: readonly string[];
	readonly slots: readonly string[];
	readonly seams: readonly string[];
}

export function references(body: Body): BodyReferences {
	const tests: string[] = [];
	const slots: string[] = [];
	const seams: string[] = [];
	const walk = (nodes: Body): void => {
		for (const node of nodes) {
			switch (node.kind) {
				case 'slot':
					slots.push(node.name);
					break;
				case 'seam':
					seams.push(node.field);
					break;
				case 'if':
					for (const arm of node.arms) {
						tests.push(...armTests(arm));
						walk(arm.body);
					}
					if (node.fallback !== undefined) walk(node.fallback);
					break;
				case 'repeat':
					tests.push(node.test);
					walk(node.body);
					break;
				default:
					break;
			}
		}
	};
	walk(body);
	return { tests, slots, seams };
}

function alternativesOf(node: IfNode): readonly Body[] {
	return [...node.arms.map((arm) => arm.body), ...(node.fallback === undefined ? [] : [node.fallback])];
}

export function writesDepth(body: Body): boolean {
	return body.some((node) => node.kind === 'indent' || node.kind === 'dedent' || (node.kind === 'if' && alternativesOf(node).some(writesDepth)));
}

export function bodySlotOrder(body: Body): string[] {
	const order = [...new Set(references(body).slots)];
	const rank = new Map(order.map((name, at) => [name, at]));
	const check = (nodes: Body): void => {
		nodes.forEach((node, at) => {
			if (node.kind === 'if') alternativesOf(node).forEach(check);
			const earlier = references([node]).slots;
			for (const later of references(nodes.slice(at + 1)).slots) {
				for (const name of earlier) {
					if (name !== later && rank.get(name)! > rank.get(later)!) {
						throw new Error(`render body writes slots '${later}' and '${name}' in both orders`);
					}
				}
			}
		});
	};
	check(body);
	return order;
}

export type EdgePartSpec =
	| { readonly token: string }
	| { readonly cell: string; readonly kinds?: readonly string[] }
	| { readonly guarded: string; readonly token: string; readonly kinds?: readonly string[] };

export interface KindEdge {
	readonly kindId: number;
	readonly side: 'before' | 'after';
	readonly flank?: boolean;
}

interface EdgeGuard {
	readonly slot: string;
	readonly kinds?: readonly string[];
}

export function bodyEdgeParts(body: Body, side: 'before' | 'after', optional: (slot: string) => boolean = () => false): EdgePartSpec[] {
	const parts: EdgePartSpec[] = [];
	const ofKinds = (guard: EdgeGuard | undefined) => (guard?.kinds === undefined ? {} : { kinds: guard.kinds });
	const token = (name: string, guard: EdgeGuard | undefined): EdgePartSpec => (guard === undefined ? { token: name } : { guarded: guard.slot, token: name, ...ofKinds(guard) });
	const refuseUnderKinds = (guard: EdgeGuard | undefined, slot: string): void => {
		if (guard?.kinds !== undefined && guard.slot !== slot) {
			throw new Error(`render body writes '${slot}' at its ${side} edge under an arm gated by '${guard.slot}''s kind`);
		}
	};
	const within = (guard: EdgeGuard | undefined, arm: IfArm): EdgeGuard => {
		refuseUnderKinds(guard, arm.test);
		if (arm.kinds !== undefined) return { slot: arm.test, kinds: arm.kinds };
		return guard?.slot === arm.test ? guard : { slot: arm.test };
	};
	const walk = (nodes: Body, guard: EdgeGuard | undefined): boolean => {
		for (const node of side === 'before' ? nodes : [...nodes].reverse()) {
			switch (node.kind) {
				case 'text':
					if (isWhitespaceOnly(node.text)) break;
					parts.push(token(node.text, guard));
					return true;
				case 'tokenSeam':
					parts.push(token(node.text, guard));
					return true;
				case 'indent':
					parts.push(token(INDENT_TEXT, guard));
					return true;
				case 'dedent':
					parts.push(token(DEDENT_TEXT, guard));
					return true;
				case 'slot':
					refuseUnderKinds(guard, node.name);
					parts.push({ cell: node.name, ...ofKinds(guard) });
					if (node.name === guard?.slot || !optional(node.name)) return true;
					break;
				case 'if': {
					const writes = (alternative: Body, inner: EdgeGuard | undefined) => {
						const at = parts.length;
						const closes = walk(alternative, inner);
						return { closes, wrote: parts.length > at };
					};
					const arms = node.arms.map((arm) => writes(arm.body, within(guard, arm)));
					const otherwise = node.fallback === undefined ? undefined : writes(node.fallback, guard);
					if (otherwise?.wrote === true && arms.some((arm) => !arm.wrote)) {
						throw new Error(`render body's fallback writes at its ${side} edge beside an arm that writes nothing there`);
					}
					if (otherwise?.closes === true && arms.every((arm) => arm.closes)) return true;
					break;
				}
				case 'repeat':
					if (walk(node.body, within(guard, { test: node.test, body: node.body })) && !optional(node.test)) return true;
					break;
				default:
					break;
			}
		}
		return false;
	};
	walk(body, undefined);
	return parts;
}

export function slotMultiplicity(body: Body): ReadonlyMap<string, number> {
	const counts = new Map<string, number>();
	for (const node of body) {
		if (node.kind === 'slot') {
			counts.set(node.name, (counts.get(node.name) ?? 0) + 1);
			continue;
		}
		if (node.kind !== 'if') continue;
		const widest = new Map<string, number>();
		for (const alternative of alternativesOf(node)) {
			for (const [name, count] of slotMultiplicity(alternative)) widest.set(name, Math.max(widest.get(name) ?? 0, count));
		}
		for (const [name, count] of widest) counts.set(name, (counts.get(name) ?? 0) + count);
	}
	return counts;
}

export function duplicateSlots(body: Body): string[] {
	return [...slotMultiplicity(body)].filter(([, count]) => count > 1).map(([name]) => name);
}

export type ViewKind = 'single' | 'optional' | 'list' | 'text';

export interface Flanks {
	readonly prefix: string;
	readonly suffix: string;
}

export interface LiftedGates {
	readonly body: Body;
	readonly flanks: ReadonlyMap<string, Flanks>;
}

function literalOf(nodes: Body): string | undefined {
	let out = '';
	for (const node of nodes) {
		switch (node.kind) {
			case 'text':
				out += node.text;
				break;
			case 'space':
				out += ' ';
				break;
			default:
				return undefined;
		}
	}
	return out;
}

export function liftGates(body: Body, viewOf: (name: string) => ViewKind): LiftedGates {
	const flanks = new Map<string, Flanks>();
	const lift = (nodes: Body): Body => {
		const out: Body[] = [];
		for (const node of nodes) {
			if (node.kind !== 'if') {
				out.push([node]);
				continue;
			}
			const arms = node.arms.map((arm) => ({ ...arm, body: lift(arm.body) }));
			const fallback = node.fallback === undefined ? undefined : lift(node.fallback);
			const only = arms.length === 1 && fallback === undefined && arms[0]!.kinds === undefined && arms[0]!.or === undefined ? arms[0]! : undefined;
			const at = only?.body.findIndex((n) => n.kind === 'slot' && n.name === only.test) ?? -1;
			const prefix = only === undefined || at === -1 ? undefined : literalOf(only.body.slice(0, at));
			const suffix = only === undefined || at === -1 ? undefined : literalOf(only.body.slice(at + 1));
			const kind = only === undefined ? 'text' : viewOf(only.test);
			const flanksJoin = only?.body.some((n) => n.kind === 'text' && n.join !== undefined) === true;
			if (only === undefined || prefix === undefined || suffix === undefined || kind === 'text' || flanksJoin) {
				out.push([{ ...node, arms, fallback }]);
				continue;
			}
			const gated = [only.body[at]!];
			if (kind === 'single') {
				out.push(concat(text(prefix), gated, text(suffix)));
				continue;
			}
			if (prefix !== '' || suffix !== '') {
				const prior = flanks.get(only.test);
				if (prior !== undefined && (prior.prefix !== prefix || prior.suffix !== suffix)) {
					throw new Error(
						`liftGates: slot '${only.test}' is gated with two different flanks (${JSON.stringify(prior)} and ${JSON.stringify({ prefix, suffix })})`
					);
				}
				flanks.set(only.test, { prefix, suffix });
			}
			out.push(gated);
		}
		return concat(...out);
	};
	return { body: lift(body), flanks };
}

export interface RustBodyPrinter {
	readonly field: (name: string) => string;
	/** The kind id and side of a seam that is the kind's own edge, written from the node's base edges. */
	readonly edge?: (name: string) => KindEdge | undefined;
	/** The `options::SITE_*` constant of the seam site a body names. */
	readonly site: (name: string) => string;
	/** The Rust slice literal naming these kinds' ids, for a kind-gated arm. */
	readonly kinds: (names: readonly string[]) => string;
	readonly innerGap?: (name: string) => boolean;
	readonly optional?: (name: string) => boolean;
	readonly unitSlot?: (name: string) => string | undefined;
	readonly armSeams?: (name: string) => readonly ArmSeams[] | undefined;
}

export interface ArmSeams {
	readonly kinds: string;
	readonly before?: string;
	readonly immediate: boolean;
	readonly after?: string;
}

function armSeamLines(field: string, arms: readonly ArmSeams[], side: 'before' | 'after'): string[] {
	return arms.flatMap((arm) => {
		const writes =
			side === 'before'
				? [...(arm.before === undefined ? [] : [`w.site_at(options::${arm.before});`]), ...(arm.immediate ? [`w.seam(${TIGHT_KINDS});`] : [])]
				: arm.after === undefined
					? []
					: [`w.site_at(options::${arm.after});`];
		return writes.length === 0 ? [] : [`if ${field}.kind_in(&*w, ${arm.kinds}) { ${writes.join(' ')} }`];
	});
}

export function escapeBraces(value: string): string {
	return value.replaceAll('{', '{{').replaceAll('}', '}}');
}

export function templateOf(flanks: Flanks | undefined): string {
	if (flanks === undefined) return '{}';
	return `${escapeBraces(flanks.prefix)}{}${escapeBraces(flanks.suffix)}`;
}

const SEAM_NODES: ReadonlySet<BodyNode['kind']> = new Set(['seam', 'adjacent', 'wordSeam', 'tokenSeam']);

export function doubledFlanks(body: Body, path = 'body', precededBySeam = false): string[] {
	const found: string[] = [];
	let run: BodyNode[] = precededBySeam ? [{ kind: 'seam', field: '' }] : [];
	const close = (at: number): void => {
		if (run.length > 1 && run.some((n) => n.kind === 'adjacent' || n.kind === 'wordSeam')) {
			found.push(`${path}[${at - run.length}..${at}] ${run.map((n) => n.kind).join('+')}`);
		}
		run = [];
	};
	body.forEach((node, i) => {
		if (SEAM_NODES.has(node.kind)) {
			run.push(node);
			return;
		}
		const seamed = run.length > 0;
		close(i);
		if (node.kind === 'if') {
			node.arms.forEach((arm, a) => found.push(...doubledFlanks(arm.body, `${path}.if[${i}].arm${a}`, seamed)));
			if (node.fallback !== undefined) found.push(...doubledFlanks(node.fallback, `${path}.if[${i}].else`, seamed));
		}
	});
	close(body.length);
	return found;
}

export function joinArmConst(arm: JoinArm): string {
	return `::sittir_core::render::JoinArm::${arm.previous ? (arm.next ? 'BOTH' : 'PREVIOUS') : arm.next ? 'NEXT' : 'NONE'}`;
}

export function printRustBody(body: Body, printer: RustBodyPrinter): string[] {
	return [...printStatements(body, printer, 1), '    Ok(())'];
}

function splitLeadingWhitespace(text: string): { readonly run: string; readonly rest: string } {
	let end = 0;
	while (end < text.length && /\s/.test(text[end]!)) end++;
	return { run: text.slice(0, end), rest: text.slice(end) };
}

function printStatements(
	body: Body,
	printer: RustBodyPrinter,
	depth: number,
	seatedGaps: ReadonlySet<string> = new Set()
): string[] {
	const pad = '    '.repeat(depth);
	const lines: string[] = [];
	const seated = new Set(seatedGaps);
	const seatGap = (name: string): void => {
		if (seated.has(name) || printer.innerGap?.(name) !== true) return;
		seated.add(name);
		lines.push(
			`${pad}::sittir_core::layout::BodyLayout::render_inner(node.layout(), w)?;`
		);
	};
	let literal = '';
	let runText = false;
	let runPrevious = false;
	let runNext = false;
	const flush = (): void => {
		if (literal === '') return;
		const arm = armOf(runPrevious, runNext);
		if (arm !== undefined) lines.push(`${pad}w.join_arm(${joinArmConst(arm)});`);
		lines.push(`${pad}w.text(${rustStringLiteral(literal)})?;`);
		literal = '';
		runText = false;
		runPrevious = false;
		runNext = false;
	};
	let pendingText: string | undefined;
	let hasPendingText = false;
	for (let i = 0; i < body.length; i++) {
		const node = body[i]!;
		const next = body[i + 1];
		let payload = '';
		if ((node.kind === 'indent' || node.kind === 'dedent' || node.kind === 'tokenSeam') && next?.kind === 'text') {
			const split = splitLeadingWhitespace(next.text);
			if (split.run !== '') {
				payload = split.run;
				pendingText = split.rest;
				hasPendingText = true;
			}
		}
		switch (node.kind) {
			case 'text': {
				const text = hasPendingText ? pendingText! : node.text;
				hasPendingText = false;
				if (!runText) runPrevious = node.join?.previous === true;
				runText = true;
				runNext = node.join?.next === true;
				literal += text;
				break;
			}
			case 'space':
				literal += ' ';
				break;
			case 'adjacent': {
				flush();
				const left = body[i - 1];
				if (left?.kind === 'slot' && printer.optional?.(left.name) === true) {
					lines.push(`${pad}if ${printer.field(left.name)}.is_present() {`);
					lines.push(`${pad}    w.seam(${TIGHT_KINDS});`);
					lines.push(`${pad}}`);
				} else {
					lines.push(`${pad}w.seam(${TIGHT_KINDS});`);
				}
				break;
			}
			case 'slot': {
				flush();
				seatGap(node.name);
				const unit = printer.unitSlot?.(node.name);
				const field = printer.field(node.name);
				const arms = printer.armSeams?.(node.name) ?? [];
				const render =
					unit === undefined
						? `${field}.render(w)?;`
						: `::sittir_core::layout::BodyLayout::render_unit(node.layout(), ${rustStringLiteral(unit)}, ::sittir_core::types::ItemIndex(0), w, |w| ${field}.render(w))?;`;
				const join = node.join === undefined ? [] : [printer.optional?.(node.name) === true ? `if ${field}.is_present() { w.join_arm(${joinArmConst(node.join)}); }` : `w.join_arm(${joinArmConst(node.join)});`];
				lines.push(...[...join, ...armSeamLines(field, arms, 'before'), render, ...armSeamLines(field, arms, 'after')].map((line) => `${pad}${line}`));
				break;
			}
			case 'seam': {
				flush();
				const edge = printer.edge?.(node.field);
				if (edge !== undefined) {
					const side = edge.side === 'before' ? 'Before' : 'After';
					const args = `::sittir_core::types::KindId(${edge.kindId}), ::sittir_core::options::Side::${side}, ::sittir_core::layout::BodyLayout::edges(node.layout()).${edge.side}`;
					lines.push(`${pad}${edge.flank === undefined ? `w.edge(${args})` : `w.root_edge(${args}, ${edge.flank})`};`);
				} else {
					lines.push(`${pad}w.site_at(${printer.site(node.field)});`);
				}
				break;
			}
			case 'indent':
				flush();
				lines.push(`${pad}w.indent();`);
				lines.push(`${pad}w.seam(${breakingKindsOfText(payload === '' ? DEPTH_BREAK : payload)});`);
				break;
			case 'dedent':
				flush();
				if (payload !== '') {
					lines.push(`${pad}w.dedent(${layoutKindsOfText(payload)});`);
				} else {
					lines.push(`${pad}w.dedent(${NO_KINDS});`);
				}
				break;
			case 'tokenSeam':
				flush();
				lines.push(`${pad}w.${node.lexeme === true ? 'lexeme_seam' : 'seam'}(${layoutKindsOfText(node.text + payload)});`);
				break;
			case 'wordSeam':
				flush();
				lines.push(`${pad}w.seam(${SEPARATING_KINDS});`);
				break;
			case 'if': {
				flush();
				const only = node.arms.length === 1 && node.fallback === undefined ? node.arms[0]! : undefined;
				const paddedGap =
					only !== undefined &&
					node.padded === true &&
					only.kinds === undefined &&
					only.or === undefined &&
					!seated.has(only.test) &&
					printer.innerGap?.(only.test) === true
						? only.test
						: undefined;
				for (const arm of node.arms) {
					if (arm.kinds === undefined) for (const test of armTests(arm)) if (test !== paddedGap) seatGap(test);
				}
				const gatedGaps = new Set(seated);
				node.arms.forEach((arm, i) => {
					const test =
						arm.kinds === undefined
							? arm.test === paddedGap
								? `${printer.field(arm.test)}.is_present() || ::sittir_core::layout::BodyLayout::has_inner(node.layout())`
								: armTests(arm).map((test) => `${printer.field(test)}.is_present()`).join(' || ')
							: `${printer.field(arm.test)}.kind_in(&*w, ${printer.kinds(arm.kinds)})`;
					lines.push(`${pad}${i === 0 ? 'if' : '} else if'} ${test} {`);
					lines.push(...printStatements(arm.body, printer, depth + 1, gatedGaps));
				});
				if (node.fallback !== undefined) {
					lines.push(`${pad}} else {`);
					lines.push(...printStatements(node.fallback, printer, depth + 1, gatedGaps));
				}
				lines.push(`${pad}}`);
				break;
			}
			case 'repeat':
				flush();
				lines.push(`${pad}for _ in 0..${printer.field(node.test)} {`);
				lines.push(...printStatements(node.body, printer, depth + 1, seated));
				lines.push(`${pad}}`);
				break;
			default: {
				const _exhaustive: never = node;
				throw new Error(`printRustBody: unhandled node ${(_exhaustive as BodyNode).kind}`);
			}
		}
	}
	flush();
	return lines;
}
