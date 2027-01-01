import { breakingKindsRefOfText, layoutKindsRefOfText } from '../compiler/model/layout-kinds.ts';
import { isDepthText, DEPTH_BREAK } from '../dsl/primitives/spacing.ts';
import { DEDENT_TEXT, INDENT_TEXT } from '@semmetree/model/spacing';
import type { JoinArm, TextNode, SlotNode, SeamNode, TokenSeamNode, IfArm, IfNode, RepeatNode, BodyNode, Body } from '@semmetree/model/render-body';
import { armOf, bothArms, concat, text } from '@semmetree/model/render-body';
import type { JoinArmInput, RenderStatementInput, RenderTestInput } from './inputs/render-module.ts';

export function isWhitespaceOnly(text: string): boolean {
	return text.trim() === '';
}

export function armTests(arm: IfArm): readonly string[] {
	return arm.or === undefined ? [arm.test] : [arm.test, ...arm.or];
}
export const SPACE: Body = [{ kind: 'space' }];
export const ADJACENT: Body = [{ kind: 'adjacent' }];
export const INDENT: Body = [{ kind: 'indent' }];
export const DEDENT: Body = [{ kind: 'dedent' }];

export function tokenSeam(text: string, lexeme = false): Body {
	return [lexeme ? { kind: 'tokenSeam', text, lexeme } : { kind: 'tokenSeam', text }];
}

export function literalBody(value: string, lexeme = false): Body {
	if (isDepthText(value)) return value === INDENT_TEXT ? INDENT : DEDENT;
	return isWhitespaceOnly(value) ? tokenSeam(value, lexeme) : text(value);
}

export function seam(field: string): Body {
	return [{ kind: 'seam', field }];
}

export function repeat(test: string, body: Body): Body {
	return [{ kind: 'repeat', test, body }];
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

function sameArm(a: JoinArm | undefined, b: JoinArm | undefined): boolean {
	return (a?.previous === true) === (b?.previous === true) && (a?.next === true) === (b?.next === true) && a?.ends === b?.ends;
}

const armOfText = (text: string, arm: JoinArm): JoinArm | undefined => armOf(arm.previous, arm.next && (arm.ends === undefined || arm.ends.includes(text.at(-1)!)));

function armed<N extends TextNode | SlotNode>(node: N, arm: JoinArm): N {
	const join = bothArms(node.join, node.kind === 'text' ? armOfText(node.text, arm) : arm);
	return join === undefined ? node : { ...node, join };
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

function mapSlots(body: Body, map: (node: SlotNode) => SlotNode): Body {
	return body.map((node): BodyNode => {
		if (node.kind === 'slot') return map(node);
		if (node.kind === 'repeat') return { ...node, body: mapSlots(node.body, map) };
		if (node.kind !== 'if') return node;
		return { ...node, arms: node.arms.map((arm) => ({ ...arm, body: mapSlots(arm.body, map) })), fallback: node.fallback === undefined ? undefined : mapSlots(node.fallback, map) };
	});
}

function slotNodesOf(body: Body): readonly SlotNode[] {
	return body.flatMap((node) => {
		if (node.kind === 'slot') return [node];
		if (node.kind === 'repeat') return slotNodesOf(node.body);
		return node.kind === 'if' ? alternativesOf(node).flatMap(slotNodesOf) : [];
	});
}

export function withoutSlotArms(body: Body): Body {
	return mapSlots(body, ({ kind, name }) => ({ kind, name }));
}

export function withSlotArms(body: Body, from: Body): Body {
	const held = slotNodesOf(from).filter((node) => node.join !== undefined);
	return mapSlots(body, (node) => held.filter(({ name }) => name === node.name).reduce((own, { join }) => armed(own, join!), node));
}

export function sharedBody(bodies: readonly [Body, ...Body[]]): Body | undefined {
	const [first, ...rest] = bodies.map(withoutSlotArms);
	return rest.every((body) => equalBodies(first!, body)) ? withSlotArms(bodies[0], bodies.flat()) : undefined;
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

export function slotsPickingTokens(body: Body): string[] {
	const slots = new Set<string>();
	const walk = (nodes: Body, by: string | undefined): void => {
		for (const node of nodes) {
			if (node.kind === 'if') {
				for (const arm of node.arms) walk(arm.body, arm.kinds === undefined ? by : arm.test);
				if (node.fallback !== undefined) walk(node.fallback, node.arms.find((arm) => arm.kinds !== undefined)?.test ?? by);
			} else if (node.kind === 'repeat') walk(node.body, by);
			else if (by !== undefined && ((node.kind === 'text' && !isWhitespaceOnly(node.text)) || (node.kind === 'slot' && node.name !== by))) slots.add(by);
		}
	};
	walk(body, undefined);
	return [...slots];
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

export interface RenderBodyFacts {
	readonly field: (name: string) => string;
	readonly edge?: (name: string) => KindEdge | undefined;
	readonly site: (name: string) => string;
	readonly kindIds: (names: readonly string[]) => readonly number[];
	readonly innerGap?: (name: string) => boolean;
	readonly optional?: (name: string) => boolean;
	readonly unitSlot?: (name: string) => string | undefined;
	readonly armSeams?: (name: string) => readonly ArmSeams[] | undefined;
}

export interface ArmSeams {
	readonly kindIds: readonly number[];
	readonly before?: string;
	readonly immediate: boolean;
	readonly after?: string;
}

const TIGHT_SEAM: RenderStatementInput = { tag: 'seam', kinds: { member: 'TIGHT' } };

const when = (test: RenderTestInput, body: readonly RenderStatementInput[]): RenderStatementInput => ({ tag: 'if', arms: [{ when: test, body }] });

const whenPresent = (field: string, statement: RenderStatementInput): RenderStatementInput => when({ tag: 'present', fields: [field] }, [statement]);

function armSeamStatements(field: string, arms: readonly ArmSeams[], side: 'before' | 'after'): RenderStatementInput[] {
	return arms.flatMap(({ kindIds, immediate, [side]: site }) => {
		const body: RenderStatementInput[] = [...(site === undefined ? [] : [{ tag: 'site' as const, site }]), ...(side === 'before' && immediate ? [TIGHT_SEAM] : [])];
		return body.length === 0 ? [] : [when({ tag: 'kindIn', field, kindIds }, body)];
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

export function joinArmInput(arm: JoinArm): JoinArmInput {
	return { arm: arm.previous ? (arm.next ? 'BOTH' : 'PREVIOUS') : arm.next ? 'NEXT' : 'NONE', ...(arm.ends === undefined ? {} : { ends: arm.ends }) };
}

function splitLeadingWhitespace(text: string): { readonly run: string; readonly rest: string } {
	let end = 0;
	while (end < text.length && /\s/.test(text[end]!)) end++;
	return { run: text.slice(0, end), rest: text.slice(end) };
}

export function renderStatements(body: Body, facts: RenderBodyFacts, seatedGaps: ReadonlySet<string> = new Set()): RenderStatementInput[] {
	const statements: RenderStatementInput[] = [];
	const seated = new Set(seatedGaps);
	const seatGap = (name: string): void => {
		if (seated.has(name) || facts.innerGap?.(name) !== true) return;
		seated.add(name);
		statements.push({ tag: 'innerGap' });
	};
	let literal = '';
	let runText = false;
	let runPrevious = false;
	let runNext = false;
	const flush = (): void => {
		if (literal === '') return;
		const arm = armOf(runPrevious, runNext);
		if (arm !== undefined) statements.push({ tag: 'joinArm', ...joinArmInput(arm) });
		statements.push({ tag: 'text', text: literal });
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
				statements.push(left?.kind === 'slot' && facts.optional?.(left.name) === true ? whenPresent(facts.field(left.name), TIGHT_SEAM) : TIGHT_SEAM);
				break;
			}
			case 'slot': {
				flush();
				seatGap(node.name);
				const unit = facts.unitSlot?.(node.name);
				const field = facts.field(node.name);
				const arms = facts.armSeams?.(node.name) ?? [];
				const join: RenderStatementInput | undefined = node.join === undefined ? undefined : { tag: 'joinArm', ...joinArmInput(node.join) };
				statements.push(
					...(join === undefined ? [] : [facts.optional?.(node.name) === true ? whenPresent(field, join) : join]),
					...armSeamStatements(field, arms, 'before'),
					unit === undefined ? { tag: 'slot', field } : { tag: 'slot', field, unit },
					...armSeamStatements(field, arms, 'after')
				);
				break;
			}
			case 'seam': {
				flush();
				const edge = facts.edge?.(node.field);
				const beyond = edge?.side === 'before' ? body.slice(0, i) : body.slice(i + 1);
				const atSlot = beyond.some((part) => part.kind === 'seam' && part.field === node.field);
				statements.push(edge === undefined || atSlot ? { tag: 'site', site: facts.site(node.field) } : { tag: 'edge', ...edge });
				break;
			}
			case 'indent':
				flush();
				statements.push({ tag: 'indent' }, { tag: 'seam', kinds: breakingKindsRefOfText(payload === '' ? DEPTH_BREAK : payload) });
				break;
			case 'dedent':
				flush();
				statements.push({ tag: 'dedent', kinds: payload === '' ? { member: 'NONE' } : layoutKindsRefOfText(payload) });
				break;
			case 'tokenSeam': {
				flush();
				const kinds = layoutKindsRefOfText(node.text + payload);
				statements.push(node.lexeme === true ? { tag: 'seam', kinds, lexeme: true } : { tag: 'seam', kinds });
				break;
			}
			case 'wordSeam':
				flush();
				statements.push({ tag: 'seam', kinds: { member: 'SEPARATING' } });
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
					facts.innerGap?.(only.test) === true
						? only.test
						: undefined;
				for (const arm of node.arms) {
					if (arm.kinds === undefined) for (const test of armTests(arm)) if (test !== paddedGap) seatGap(test);
				}
				const gatedGaps = new Set(seated);
				const testOf = (arm: IfArm): RenderTestInput => {
					if (arm.kinds !== undefined) return { tag: 'kindIn', field: facts.field(arm.test), kindIds: facts.kindIds(arm.kinds) };
					const present = { tag: 'present', fields: armTests(arm).map(facts.field) } as const;
					return arm.test === paddedGap ? { ...present, inner: true } : present;
				};
				const arms = node.arms.map((arm) => ({ when: testOf(arm), body: renderStatements(arm.body, facts, gatedGaps) }));
				statements.push(node.fallback === undefined ? { tag: 'if', arms } : { tag: 'if', arms, fallback: renderStatements(node.fallback, facts, gatedGaps) });
				break;
			}
			case 'repeat':
				flush();
				seatGap(node.test);
				statements.push({ tag: 'repeat', count: facts.field(node.test), body: renderStatements(node.body, facts, seated) });
				break;
			default: {
				const _exhaustive: never = node;
				throw new Error(`renderStatements: unhandled node ${(_exhaustive as BodyNode).kind}`);
			}
		}
	}
	flush();
	return statements;
}
