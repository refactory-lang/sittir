import { entriesBeside, setSides, sidesRead } from '../sides.ts';
import { TRIVIA_SIDES } from '../trivia.ts';
import type { TriviaSideName } from '../read.ts';
import { isLeafLiteral } from '../handle.ts';
import { WordLiteral } from '../leaf-literal.ts';
import { commentOncePlaced, currentHandle, placeOnceBuilt, type EngineHandle, type Placing } from '../engine-scope.ts';
import { DraftNode, draftInScope, type DraftSession } from '../draft.ts';
import { sidesOf } from '../node-data.ts';
import { startsApart } from './placement.ts';
import { handleOf, isEmptyNode, storesNothingIn } from '../utils.ts';
import type { AnyUntypedNode, TriviaFacts } from '@semmetree/types';
import { literalValueIs, statedTextOf } from './facts.ts';
import { itemsAt, rowsOf } from './project-values.ts';
import { hasKind } from './slot-values.ts';

interface SlotTemplate {
	readonly slot: string;
	readonly pattern: string;
	readonly holes: readonly string[];
	readonly match: string;
}

interface Structure {
	readonly $value?: string | number | bigint | boolean;
	readonly $modifiers?: readonly string[];
	readonly [slot: string]: unknown;
}

const slotKeys = (structure: object): readonly string[] => Object.keys(structure).filter((key) => !key.startsWith('$'));

const spelledValue = (value: Structure['$value']): string =>
	typeof value === 'string' ? `"${value}"` : typeof value === 'bigint' ? `${value}n` : Object.is(value, -0) ? '-0' : String(value);

function spellSlot(path: string, structure: object, template: SlotTemplate): string {
	let at = 0;
	const text = template.pattern.replaceAll('${string}', () => {
		const hole = template.holes[at++]!;
		const filled = statedTextOf((structure as Readonly<Record<string, unknown>>)[hole]);
		if (typeof filled !== 'string') throw new Error(`portable build: ${path} spells ${template.slot} from ${hole}, which is missing`);
		return filled;
	});
	if (!new RegExp(template.match, 'u').test(text)) throw new Error(`portable build: ${path} spells ${template.slot} ${JSON.stringify(text)}, which ${template.match} does not match`);
	return text;
}

export function spelledFrom<T extends object>(path: string, input: T, template: SlotTemplate): T {
	const out: Record<string, unknown> = { ...(input as Readonly<Record<string, unknown>>) };
	for (const hole of template.holes) delete out[hole];
	out[template.slot] = spellSlot(path, input, template);
	return out as T;
}

export function respelled<T extends object>(path: string, input: T, templates: Readonly<Record<string, SlotTemplate>>): T {
	const given = input as Readonly<Record<string, unknown>> & { readonly $modifiers?: readonly string[] };
	return Object.entries(templates).reduce<T>((out, [flag, template]) => {
		if (given.$modifiers?.includes(flag) === true) return spelledFrom(path, out, template);
		const text = statedTextOf(given[template.slot]);
		if (typeof text === 'string' && new RegExp(template.match, 'u').test(text))
			throw new Error(`portable build: ${path}: ${template.slot} ${JSON.stringify(text)} reads as ${flag}; set ${flag} and state ${template.holes.join(', ')}`);
		return out;
	}, input);
}

export const noFormBuildsError = (language: string, path: string, given: object | string, presences: readonly { readonly absent: readonly string[]; readonly required: readonly string[] }[]): Error => {
	const structure: Structure = typeof given === 'string' ? { $value: given } : { ...given };
	const slots = slotKeys(structure);
	const flags = structure.$modifiers ?? [];
	const stated = [
		...(structure.$value === undefined ? [] : [`value ${spelledValue(structure.$value)}`]),
		...(slots.length === 0 && structure.$value === undefined ? ['no slots'] : slots.length === 0 ? [] : [`slots ${slots.join(', ')}`]),
		...(flags.length === 0 ? [] : [`modifiers ${flags.join(', ')}`])
	];
	const needed = [
		...new Set(
			presences.flatMap(({ required, absent }) => {
				const missing = required.filter((name) => structure[name] === undefined);
				return missing.length > 0 && absent.every((name) => structure[name] === undefined) ? [missing.join(' and ')] : [];
			})
		)
	];
	return new Error(`portable build: no ${language} form of ${path} builds this structure (${stated.join(', ')})${needed.length === 0 ? '' : `; it needs ${needed.join(', or ')}`}`);
};

export const unrouted = (owner: string, slot: string, why?: string): never => {
	throw new Error(`${owner} has no slot ${slot}${why === undefined ? '' : `: ${why}`}`);
};

export const unbuilt = (owner: string, value: { readonly $path?: string } | null | undefined): never => {
	if (value === null) throw new Error(`${owner} takes no null. A null is a hole, which only a list that has holes takes; the null literal is { $path: 'literal.null' }`);
	throw new Error(`${owner} takes no ${value?.$path ?? (Array.isArray(value) ? 'list' : typeof value === 'object' ? 'structure with no $path' : typeof value)}`);
};

export const holdsNone = (owner: string, end: unknown, items: readonly unknown[]): end is undefined => {
	if (end !== undefined) return false;
	if (items.length > 0) unbuilt(owner, end);
	return true;
};

export const unset = (owner: string, fact: string): never => {
	throw new Error(`${owner}: $at names ${fact}, which it does not set`);
};

export function refuseUnheld(
	owner: string,
	structure: unknown,
	slots: readonly string[] = [],
	modifiers: readonly string[] = [],
	facts: readonly string[] = [],
	lacked?: (slot: string) => string | null | undefined
): void {
	if (typeof structure !== 'object' || structure === null) return;
	for (const key in structure) {
		const value = (structure as Readonly<Record<string, unknown>>)[key];
		if (value === undefined || key === '$path') continue;
		if (key === '$trivia') {
			if (owner === 'comment' || owner.startsWith('comment.')) throw new Error(`${owner} takes no $trivia`);
			continue;
		}
		if (value === null) unbuilt(`${owner}.${key}`, value);
		if (key === '$modifiers') {
			const modifier = [value as string | readonly string[]].flat().find((name) => !modifiers.includes(name));
			if (modifier !== undefined) throw new Error(`${owner} builds no modifier ${modifier}`);
		} else if (key === '$at') {
			for (const fact in value) if ((value as Readonly<Record<string, unknown>>)[fact] !== undefined && !facts.includes(fact)) unset(owner, fact);
		} else if (!slots.includes(key)) {
			const why = lacked?.(key);
			if (why === undefined || !(Array.isArray(value) && value.length === 0)) unrouted(owner, key, why ?? undefined);
		}
	}
}

type Sides = Partial<Record<TriviaSideName, readonly unknown[]>>;
type Built = { readonly $type: number };
type CommentNodes = ((comment: unknown) => readonly unknown[]) & { readonly joins?: (path: string, value: string) => boolean; readonly placed?: Placing; readonly endsLine?: (kind: number) => boolean };

type StructureKinds = (kind: number) => boolean;

const childrenOf = (node: Built): readonly Built[] => rowsOf(node).flatMap((row) => itemsAt(node, row).filter(hasKind));

const holdsNothing = (node: Built, draft: DraftSession | undefined, facts: TriviaFacts): boolean => {
	if (draft === undefined) return isEmptyNode(node as unknown as AnyUntypedNode);
	const data = draft.dataOf(node as unknown as DraftNode);
	return data.form !== 'slots' || storesNothingIn({ $type: data.kind, ...data.slots } as unknown as AnyUntypedNode, facts.innerRegions.get(data.kind), facts.namedUnits);
};

const innerHolder = (node: Built, takes: (kind: number) => boolean, isStructure: StructureKinds, draft: DraftSession | undefined, facts: TriviaFacts): Built | undefined => {
	if (takes(node.$type)) return node;
	let level: readonly Built[] = [node];
	while (level.length > 0) {
		const below: Built[] = [];
		let holder: Built | undefined;
		for (const each of level) {
			const children = draft === undefined ? childrenOf(each) : (draft.childrenOf(each as unknown as DraftNode) as unknown as readonly Built[]);
			if (takes(each.$type)) {
				if (children.length === 0 && holdsNothing(each, draft, facts) && (draft === undefined ? sidesOf(each) : draft.sidesOf(each))?.inner === undefined) holder = each;
			} else if (each === node || !isStructure(each.$type)) below.push(...(draft === undefined ? children : children.filter((child) => (child as object) instanceof DraftNode)));
		}
		if (holder !== undefined) return holder;
		level = below;
	}
	return undefined;
};

export const marked = <T>(text: T, mark: string): T => (typeof text === 'string' ? ((mark + text) as T) : text);

const LINE_END = /\r\n|[\n\r\u2028\u2029]/;

export const commentLines = (text: string | undefined): readonly string[] => (text ?? '').split(LINE_END);

const STARRED = /^[ \t]*(?=\*)/;

export const blockLines = (text: string | undefined): readonly string[] => {
	const [first, ...rest] = commentLines(text);
	while (rest.length > 0 && rest.at(-1)!.trim() === '') rest.pop();
	const body = rest.slice(rest.findIndex((line) => line.trim() !== ''));
	const column = STARRED.exec(body[0] ?? '')?.[0];
	const starred = column !== undefined && body.every((line) => STARRED.exec(line)?.[0] === column);
	const unstarred = (line: string): string => {
		if (!line.startsWith(column!)) return line;
		const kept = line.slice(column!.length);
		return kept === '*' || kept.startsWith('* ') || kept.startsWith('**') ? kept.slice(1) : kept;
	};
	const lines = [first!, ...(starred ? rest.map(unstarred) : rest)].map((line) => line.trimEnd());
	while (lines.length > 0 && lines[0] === '') lines.shift();
	while (lines.at(-1) === '') lines.pop();
	return lines.length === 0 ? [''] : lines;
};

export const docBlock = (text: string | undefined): string => {
	const lines = commentLines(text).map((line) => line.trimEnd());
	return lines.length === 1 ? lines[0]! + ' ' : `\n${lines.map((line) => ` *${line}`).join('\n')}\n `;
};

export const spacedWhere = <T>(text: T, readsAsDoc: (text: string) => boolean): T => (typeof text === 'string' && readsAsDoc(text) ? ((' ' + text) as T) : text);

export const unmarkedHtml = <T>(text: T): T => (typeof text === 'string' ? (text.replace(/^\s*(?:<!--|-->)/, '') as T) : text);

export const firstWritten = (...forms: readonly (() => readonly unknown[])[]): readonly unknown[] => {
	let refused: { readonly cause: unknown } | undefined;
	for (const form of forms) {
		try {
			return form();
		} catch (cause) {
			refused ??= { cause };
		}
	}
	throw refused!.cause;
};

const notComments = (given: unknown): never => {
	throw new Error(`$trivia takes comment structures on leading, trailing and inner, not ${JSON.stringify(given)}`);
};

const written = (comment: CommentNodes, entry: unknown): readonly unknown[] => {
	const { $path, $value = '' } = entry as { readonly $path?: string; readonly $value?: string };
	if ($path === undefined) return comment(entry);
	try {
		return comment({ $path, $value });
	} catch (cause) {
		throw new Error(`the ${$path} ${JSON.stringify($value)} can't be written here: ${(cause as Error).message}`, { cause });
	}
};

const commentGiven = (entry: object): void => {
	const { $path, $value, ...rest } = entry as Readonly<Record<string, unknown>>;
	if ($path === undefined) return;
	if (typeof $path !== 'string' || ($path !== 'comment' && !$path.startsWith('comment.'))) return notComments(entry);
	const extra = Object.keys(rest).find((key) => rest[key] !== undefined);
	if (extra !== undefined) throw new Error(`${$path} takes no ${extra}`);
	if ($value !== undefined && typeof $value !== 'string') throw new Error(`${$path}.$value takes text, not ${JSON.stringify($value)}`);
};

const sidesGiven = (trivia: unknown): Sides => {
	if (typeof trivia !== 'object' || trivia === null || Array.isArray(trivia)) return notComments(trivia);
	for (const [side, entries] of Object.entries(trivia)) {
		if (entries === undefined) continue;
		if (!(TRIVIA_SIDES as readonly string[]).includes(side) || !Array.isArray(entries) || entries.some((entry) => typeof entry !== 'object' || entry === null)) return notComments(trivia);
		entries.forEach(commentGiven);
	}
	return trivia as Sides;
};

export const joiningRuns = (joinsAt: (path: string) => boolean, block: (value: string) => unknown, nodes: (comment: any) => readonly unknown[]): CommentNodes =>
	Object.assign(nodes, {
		joins: (path: string, value: string): boolean => {
			if (!joinsAt(path)) return false;
			try {
				block(value);
				return true;
			} catch {
				return false;
			}
		}
	});

type Run = readonly [written: unknown, given: readonly object[]];

const runsOf = (entries: readonly unknown[], joins: CommentNodes['joins']): readonly Run[] => {
	if (joins === undefined) return entries.map((entry) => [entry, [entry as object]]);
	const runs: [unknown, object[]][] = [];
	let run: { readonly $path: string; readonly $value: string } | undefined;
	for (const entry of entries) {
		const { $path, $value = '' } = entry as { readonly $path?: string; readonly $value?: string };
		const joining = $path !== undefined && joins($path, $value) ? { $path, $value } : undefined;
		if (joining !== undefined && run?.$path === $path && !startsApart(entry as object)) {
			run = { $path: joining.$path, $value: `${run!.$value}\n${$value}` };
			const joined = runs.at(-1)![1];
			joined.push(entry as object);
			runs[runs.length - 1] = [run, joined];
		} else {
			run = joining;
			runs.push([entry, [entry as object]]);
		}
	}
	return runs;
};

const spansLines = (entry: unknown, node: unknown): boolean => {
	const { $path, $value = '' } = entry as { readonly $path?: string; readonly $value?: string };
	if ($path !== undefined) return LINE_END.test($value);
	return node instanceof DraftNode || LINE_END.test(String(node));
};

export const commentedBuild = <N>(node: N, input: unknown, comment: CommentNodes, isStructure: StructureKinds, path?: string): N => {
	const given = typeof input === 'object' && input !== null ? (input as { readonly $trivia?: unknown }).$trivia : undefined;
	return given === undefined ? node : attachGiven(node, input as object, given, comment, isStructure, path);
};

const isPlainObject = (node: unknown): boolean => typeof node === 'object' && node !== null && !(node instanceof DraftNode) && (node as { readonly $type?: unknown }).$type === undefined && !isLeafLiteral(node);

const attachGiven = <N>(node: N, input: object, given: unknown, comment: CommentNodes, isStructure: StructureKinds, path: string | undefined): N => {
	const trivia = sidesGiven(given);
	if (typeof node === 'number' && Object.values(trivia).some((entries) => entries !== undefined && entries.length > 0)) {
		const handle = currentHandle()!;
		node = new WordLiteral(node, handle.current.trivia.kindName(node)!, handle) as unknown as N;
	}
	if (typeof node !== 'object' || isPlainObject(node)) {
		if (Object.values(trivia).every((entries) => entries === undefined || entries.length === 0)) return node;
		const written = typeof node === 'number' ? 'written as a bare word' : typeof node === 'string' ? 'written as text inside the node that holds it' : 'built as part of the node that holds it';
		throw new Error(`${path ?? (input as { readonly $path?: string }).$path} holds no comments: it is ${written}, so put the comment on the statement that holds it`);
	}
	const ends: object[] = [];
	const nodesOf = (side: TriviaSideName, beside: boolean): unknown[] =>
		runsOf(trivia[side] ?? [], comment.joins).flatMap(([entry, given]) => {
			const nodes = written(comment, entry);
			if (beside && comment.endsLine !== undefined && nodes.some((each) => comment.endsLine!((each as Built).$type) || spansLines(entry, each))) ends.push(...given);
			return nodes;
		});
	const recorded = (): void => {
		if (ends.length > 0) placeOnceBuilt(comment.placed!, ends);
	};
	if (isLeafLiteral(node)) {
		const leading = [...nodesOf('leading', true), ...nodesOf('inner', true)];
		const trailing = nodesOf('trailing', true);
		const sides = { ...(leading.length > 0 && { leading }), ...(trailing.length > 0 && { trailing }) };
		entriesBeside(node, sides);
		recorded();
		commentOncePlaced(node as object, sides);
		return node;
	}
	const built = node as N & Built;
	const draft = built instanceof DraftNode ? draftInScope()! : undefined;
	const handle = handleOf(built) ?? currentHandle()!;
	const { innerKinds, kindName } = handle.current.trivia;
	const holder = (trivia.inner?.length ?? 0) === 0 ? undefined : innerHolder(built, (kind) => innerKinds.has(kindName(kind)!), isStructure, draft, handle.current.trivia);
	const inner = nodesOf('inner', holder === undefined);
	const opener =
		holder === undefined && refusesBefore(built, inner, draft?.kinds ?? handle) ? (draft === undefined ? childrenOf(built)[0] : (draft.childrenOf(built as unknown as DraftNode)[0] as Built | undefined)) : undefined;
	const leading = [...nodesOf('leading', true), ...(holder === undefined && opener === undefined ? inner : [])];
	const trailing = nodesOf('trailing', true);
	recorded();
	const put = (target: Built, sides: Sides): void => (draft === undefined ? setSides(target, handle, sides) : draft.sided(target as unknown as DraftNode, sides));
	if (holder !== undefined) put(holder, { inner });
	if (opener !== undefined) {
		const staged = draft !== undefined && (opener as object) instanceof DraftNode;
		const sides = { trailing: [...((staged ? draft.sidesOf(opener) : sidesRead(opener))?.trailing ?? []), ...inner] };
		if (staged) draft.sided(opener as unknown as DraftNode, sides);
		else setSides(opener, handle, sides);
	}
	if (leading.length === 0 && trailing.length === 0) return node;
	const held = draft === undefined ? sidesRead(built) : draft.sidesOf(built as unknown as DraftNode);
	put(built, { ...(leading.length > 0 && { leading: [...leading, ...(held?.leading ?? [])] }), ...(trailing.length > 0 && { trailing: [...(held?.trailing ?? []), ...trailing] }) });
	return node;
};

const refusesBefore = (node: Built, entries: readonly unknown[], refuser: Pick<EngineHandle, 'refusedComments'>): boolean => {
	if (entries.length === 0) return false;
	const refused = refuser.refusedComments?.(node.$type, 'leading') ?? [];
	return entries.some((entry) => hasKind(entry) && refused.includes(entry.$type));
};

export type SeatAgain = (value: never) => unknown;

export const standsBeside = (structure: unknown): boolean => {
	const sides = (structure as { readonly $trivia?: Sides }).$trivia;
	return sides?.leading !== undefined || sides?.trailing !== undefined;
};

export const commentedAround = (value: unknown, seat: SeatAgain, comment: CommentNodes, isStructure: StructureKinds): never => {
	const structure = value as { readonly $trivia: Sides };
	const { leading: _leading, trailing: _trailing, ...rest } = structure.$trivia;
	const built = seat({ ...structure, $trivia: Object.keys(rest).length === 0 ? undefined : rest } as never);
	return commentedBuild(built, { $trivia: sidesAround(built, structure.$trivia) }, comment, isStructure, (value as { readonly $path?: string }).$path) as never;
};

const sidesAround = (built: unknown, { leading, trailing, inner }: Sides): Sides => (typeof built === 'object' && built !== null && isLeafLiteral(built) ? { leading, trailing, inner } : { leading, trailing });

export const commentedText = (value: unknown, given: unknown, seat: SeatAgain, comment: CommentNodes, isStructure: StructureKinds): never =>
	commentedBuild(seat(given as never), value, comment, isStructure, (value as { readonly $path?: string }).$path) as never;

export function refuseOtherValue(path: string, structure: string | { readonly $path?: unknown; readonly $value?: unknown }, own: boolean | number | string): void {
	const value = typeof structure === 'string' ? structure : structure.$value;
	if (value !== undefined && !literalValueIs(value, own)) throw new Error(`${path} takes no $value ${typeof value === 'string' ? JSON.stringify(value) : String(value)}`);
}

export function refuseOtherPath(path: string, structure: unknown, texts?: true | readonly string[]): void {
	if (typeof structure === 'object' && structure !== null) {
		const given = structure as { readonly $path?: string };
		if (given.$path === undefined ? Array.isArray(structure) : given.$path !== path) unbuilt(path, given);
	} else if (typeof structure !== 'string') unbuilt(path, structure as null | undefined);
	else if (texts !== true && texts?.includes(structure) !== true) throw new Error(`${path} takes no text ${JSON.stringify(structure)}`);
}
