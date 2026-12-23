import { buildFactoryNodeFromReference, type FactoryDispatchArtifacts, type FactoryEntry, type FactoryDispatchOpts, type IrEntry, type IrSurface, type ReadNodeLike, seatKindOf, type SeatTable } from '../validate/common.ts';
import { type Seat } from '@sittir/model/node-model-members';
import type { FactoryShape } from '@sittir/model/node-model-members';
import type { NodeTrivia as ReadTrivia, TriviaEntry } from '@sittir/types';
import type { TriviaSides } from '@sittir/common';
import { isStorageKey, mapTriviaEntries, sidesOf } from '@sittir/common/utils';
import { BLANK_KIND_ID } from '@sittir/model/blank-arm';

export type Surface = 'strict' | 'loose';

export interface PrintContext {
	readonly grammar: string;
	readonly engine: string;
	readonly surface: Surface;
	readonly nested?: 'calls' | 'configs';
	readonly facts: ModelFacts;
	readonly kindNameFromId: (id: number) => string | undefined;
	readonly memberNameOfId: (id: number) => string | undefined;
	readonly blankKindId?: number;
	readonly irPathOfKind: (kind: string) => string | undefined;
	readonly delimiterArmOfId: (id: number) => string | undefined;
	readonly seats?: SeatTable;
	readonly slotNameOf: (kind: string, slot: string) => string;
	readonly slotKinds?: Record<string, Record<string, readonly string[]>>;
	readonly textLeafKinds?: ReadonlySet<string>;
	readonly leafPatterns?: Record<string, RegExp>;
	readonly leafFindings?: string[];
	readonly enumKinds?: ReadonlySet<string>;
	readonly aliasKinds?: ReadonlySet<string>;
	readonly slotStorage?: Record<string, Record<string, string>>;
	readonly memberIdOfText?: (text: string) => number | undefined;
	readonly source?: string;
}

export interface ModelFacts {
	readonly modelTypes: Record<string, string>;
	readonly subtypes: Record<string, readonly string[]>;
	readonly slotRequired: Record<string, Record<string, boolean>>;
	readonly slotMultiple: Record<string, Record<string, boolean>>;
	readonly slotDefaults: Record<string, Record<string, string>>;
	readonly bareAccepts: Record<string, readonly string[]>;
	readonly textLeavesThrough: Record<string, readonly string[]>;
	readonly forwardsTo: Record<string, string>;
	readonly forwardsArguments: ReadonlySet<string>;
	readonly listDefaults: Record<string, string>;
	readonly listElementKinds: Record<string, readonly string[]>;
	readonly hoistedKinds: ReadonlySet<string>;
	readonly unitKinds: ReadonlySet<string>;
	readonly kindIdOfName: (kind: string) => number | undefined;
}

export interface PrintedFacts {
	readonly text?: string;
	readonly inner?: unknown;
	readonly elements?: { readonly options?: Record<string, unknown>; readonly items: readonly unknown[] };
	readonly config?: string;
	readonly emptyCall?: string;
	readonly ownsList?: boolean;
}

export class Printed {
	$_layout?: { trivia?: ReadTrivia };
	constructor(
		readonly $type: number,
		readonly source: string,
		readonly kind?: string,
		readonly argsSource?: string,
		readonly facts?: PrintedFacts
	) {}
}

const INDENT = '\t';

function kindIdOf(kind: string, kindIdOfName: (kind: string) => number | undefined): number {
	const id = kindIdOfName(kind);
	if (id === undefined) throw new Error(`emit-factory-source: ${kind} has no parser id`);
	return id;
}

function isLoose(ctx: PrintContext): boolean {
	return ctx.surface === 'loose';
}

function buildPath(engine: string): string {
	return `${engine}.build`;
}

function kindsPath(engine: string): string {
	return `${engine}.kinds`;
}

function pad(depth: number): string {
	return INDENT.repeat(depth);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
	return v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Printed);
}

function printedSource(value: Printed): string {
	const inner = (value.$_layout?.trivia?.inner?.length ?? 0) > 0;
	return (inner ? value.facts?.emptyCall : undefined) ?? value.source;
}

function isTextLeaf(value: unknown): value is Printed & { readonly facts: { readonly text: string } } {
	return value instanceof Printed && value.facts?.text !== undefined;
}

function ownTriviaSuffix(value: Printed, ctx: PrintContext): string {
	return isTextLeaf(value) ? '' : triviaSuffix(value.$_layout?.trivia, ctx);
}

function leafWrites(kind: string, shape: FactoryShape, args: readonly unknown[], ctx: PrintContext): string[] {
	const sided = (value: unknown): number =>
		Array.isArray(value)
			? value.reduce((n: number, item) => n + sided(item), 0)
			: isPlainObject(value)
				? Object.values(value).reduce((n: number, item) => n + sided(item), 0)
				: isTextLeaf(value) && triviaSuffix(value.$_layout?.trivia, ctx) !== ''
					? 1
					: 0;
	const count = sided(args);
	if (count === 0) return [];
	const reach = (path: string, value: unknown): string[] => {
		if (Array.isArray(value)) return value.flatMap((item, index) => reach(`${path}[${index}]`, item));
		if (!isTextLeaf(value)) return [];
		const suffix = triviaSuffix(value.$_layout?.trivia, ctx);
		return suffix === '' ? [] : [`node.${path}${suffix}`];
	};
	const slots = Object.keys(ctx.slotKinds?.[kind] ?? {});
	const only = (): string => `${ctx.slotNameOf(kind, slots[0]!)}()`;
	const writes =
		shape === 'config'
			? Object.entries(isPlainObject(args[0]) ? args[0] : {}).flatMap(([key, value]) => reach(`${key}()`, value))
			: slots.length !== 1
				? []
				: shape === 'spread' || shape === 'elements'
					? reach(only(), listArgs(shape, args).items)
					: reach(only(), args[0]);
	if (writes.length !== count) {
		throw new Error(`emit-factory-source: a ${kind} holds a leaf with trivia that its factory source reaches through no accessor`);
	}
	return writes;
}

function withLeafWrites(printed: Printed | string, kind: string, shape: FactoryShape, args: readonly unknown[], ctx: PrintContext): Printed | string {
	if (!(printed instanceof Printed)) return printed;
	const writes = leafWrites(kind, shape, args, ctx);
	if (writes.length === 0) return printed;
	return new Printed(printed.$type, `((node) => (${writes.join(', ')}, node))(${printed.source})`, printed.kind);
}

function triviaSuffix(trivia: ReadTrivia | undefined, ctx: PrintContext): string {
	if (trivia === undefined) return '';
	const args = (entries: readonly unknown[]): string => entries.map((entry) => printValue(entry, ctx, 0)).join(', ');
	const side = (name: 'leading' | 'trailing'): string => {
		const entries = trivia[name] ?? [];
		return entries.length === 0 ? '' : `.$trivia.${name}(${args(entries)})`;
	};
	const inner = trivia.inner === undefined || trivia.inner.length === 0 ? '' : `.$trivia.inner(${args(trivia.inner)})`;
	return side('leading') + side('trailing') + inner;
}

function reindent(source: string, depth: number): string {
	return depth === 0 ? source : source.replace(/\n/g, `\n${pad(depth)}`);
}

function printRawNode(node: Record<string, unknown>, ctx: PrintContext, depth: number): string | undefined {
	const slotKeys = Object.keys(node).filter((k) => k.startsWith('_') && node[k] !== undefined);
	if (slotKeys.length === 1) {
		const kind = slotKeys[0]!.slice(1);
		const value = node[slotKeys[0]!];
		if (typeof value === 'string') {
			if (ctx.textLeafKinds?.has(kind)) return `${builderOf(kind, ctx)}(${JSON.stringify(value)})`;
			const id = ctx.memberIdOfText?.(value);
			return id === undefined ? JSON.stringify(value) : printValue(id, ctx, depth);
		}
		return printValue(value, ctx, depth);
	}
	if (slotKeys.length === 0 && typeof node.$text === 'number') {
		return printValue(node.$text, ctx, depth);
	}
	if (slotKeys.length === 0 && typeof node.$text === 'string') {
		const id = ctx.memberIdOfText?.(node.$text);
		if (id !== undefined) return printValue(id, ctx, depth);
		if (typeof node.$type === 'number' && ctx.memberNameOfId(node.$type) !== undefined) {
			return printValue(node.$type, ctx, depth);
		}
		return JSON.stringify(node.$text);
	}
	return undefined;
}

function isTagEntry(key: string, value: unknown): boolean {
	return key === '$type' && value instanceof Printed;
}

export function printValue(value: unknown, ctx: PrintContext, depth: number): string {
	if (value instanceof Printed) {
		return reindent(printedSource(value), depth) + ownTriviaSuffix(value, ctx);
	}
	if (typeof value === 'string') return JSON.stringify(value);
	if (typeof value === 'boolean') return String(value);
	if (typeof value === 'number') {
		if (value === ctx.blankKindId) return 'null';
		const member = ctx.memberNameOfId(value);
		if (member === undefined) throw new Error(`emit-factory-source: kind id ${value} has no kinds member`);
		return `${kindsPath(ctx.engine)}.${member}`;
	}
	if (Array.isArray(value)) {
		const [first, ...rest] = value;
		const parts = isListOptions(first)
			? [printListOptions(first, ctx), ...rest.map((v) => printValue(v, ctx, depth))]
			: value.map((v) => printValue(v, ctx, depth));
		return `[${parts.join(', ')}]`;
	}
	if (isPlainObject(value)) {
		if ('$type' in value) {
			const raw = printRawNode(value, ctx, depth);
			if (raw !== undefined) return raw;
		}
		const entries = Object.entries(value).filter(
			([k, v]) => v !== undefined && (!k.startsWith('$') || isTagEntry(k, v)) && !(Array.isArray(v) && v.length === 0)
		);
		if (entries.length === 0) return '{}';
		const body = entries.map(([k, v]) => `${pad(depth + 1)}${k}: ${printValue(v, ctx, depth + 1)},`).join('\n');
		return `{\n${body}\n${pad(depth)}}`;
	}
	return String(value);
}

function isListOptions(value: unknown): value is Record<string, unknown> {
	return isPlainObject(value) && !('$type' in value) && ('delimiter' in value || 'separator' in value);
}

function listArgs(
	shape: 'spread' | 'elements',
	args: readonly unknown[]
): { readonly options: Record<string, unknown> | undefined; readonly items: readonly unknown[] } {
	const [first, ...rest] = args;
	const options =
		shape === 'elements' ? (isListOptions(first) ? first : undefined) : isPlainObject(first) && !('$type' in first) ? first : undefined;
	return { options, items: options === undefined ? args : rest };
}

function printListOptions(options: Record<string, unknown>, ctx: PrintContext): string {
	const parts: string[] = [];
	if (typeof options.delimiter === 'number') {
		parts.push(`delimiter: ${ctx.delimiterArmOfId(options.delimiter) ?? options.delimiter}`);
	}
	if (typeof options.separator === 'number') parts.push(`separator: ${printValue(options.separator, ctx, 0)}`);
	return `{ ${parts.join(', ')} }`;
}

function leafKindsForText(kinds: readonly string[], text: string, ctx: PrintContext): string[] {
	const candidates = kinds.filter((k) => ctx.textLeafKinds?.has(k));
	const patterned = candidates.filter((k) => ctx.leafPatterns?.[k] !== undefined);
	const matched = patterned.filter((k) => ctx.leafPatterns![k]!.test(text));
	return matched.length > 0 ? matched : candidates.filter((k) => ctx.leafPatterns?.[k] === undefined);
}

function textLeafOfSlot(kind: string, property: string, text: string, ctx: PrintContext): string | undefined {
	const kinds = ctx.slotKinds?.[kind]?.[property];
	if (kinds === undefined || ctx.textLeafKinds === undefined) return undefined;
	const matched = leafKindsForText(kinds, text, ctx);
	const admitted = kinds.filter((k) => ctx.textLeafKinds!.has(k));
	if (admitted.length > 0 && matched.length !== 1 && !(matched.length > 1 && matched.every((k) => k.startsWith('_')))) {
		ctx.leafFindings?.push(
			`${kind}.${property}: ${JSON.stringify(text)} matches ${matched.length === 0 ? 'no' : `${matched.length} (${matched.join(', ')})`} leaf kind of [${admitted.join(', ')}]`
		);
	}
	return matched[0] ?? admitted[0];
}

function storesKindId(storage: string | undefined): boolean {
	return storage !== 'verbatim';
}

function printVerbatimText(
	text: string,
	leaf: string | undefined,
	ctx: PrintContext,
	slotKinds: readonly string[] = [],
	storage?: string
): unknown {
	if (leaf !== undefined) return new Printed(kindIdOf(leaf, ctx.facts.kindIdOfName), `${builderOf(leaf, ctx)}(${JSON.stringify(text)})`, leaf);
	if (slotKinds.length === 1 && ctx.facts.unitKinds.has(slotKinds[0]!)) return true;
	if (slotKinds.length === 0 && storage === 'verbatim') return text;
	const id = storesKindId(storage) ? ctx.memberIdOfText?.(text) : undefined;
	if (id !== undefined) return id;
	if (ctx.textLeafKinds?.has('identifier')) {
		return new Printed(kindIdOf('identifier', ctx.facts.kindIdOfName), `${builderOf('identifier', ctx)}(${JSON.stringify(text)})`, 'identifier');
	}
	return text;
}

function textLeafValue(v: unknown): string | undefined {
	if (typeof v === 'string') return v;
	if (!isPlainObject(v) || typeof v.$text !== 'string' || (v.$_layout as { trivia?: unknown } | undefined)?.trivia != null) return undefined;
	return Object.keys(v).some((key) => key.startsWith('_')) ? undefined : v.$text;
}

function keyOwner(kind: string, property: string, ctx: PrintContext): string {
	if (ctx.slotStorage?.[kind]?.[property] !== undefined) return kind;
	const groups = Object.values(ctx.seats?.[kind] ?? {}).flatMap((byKind) => Object.values(byKind).filter((seat) => seat.shape === 'flatten').map((seat) => seat.kind));
	return groups.find((group) => ctx.slotStorage?.[group]?.[property] !== undefined) ?? kind;
}

function wrapTextLeaves(kind: string, config: unknown, ctx: PrintContext): unknown {
	if (!isPlainObject(config)) return config;
	const out: Record<string, unknown> = {};
	for (const [property, value] of Object.entries(config)) {
		const owner = keyOwner(kind, property, ctx);
		if (ctx.slotStorage?.[owner]?.[property] === 'boolean') {
			out[property] = value === undefined || value === false || value === null ? undefined : true;
			continue;
		}
		const kinds = ctx.slotKinds?.[owner]?.[property] ?? [];
		const storage = ctx.slotStorage?.[owner]?.[property];
		const wrap = (v: unknown): unknown => {
			const text = textLeafValue(v);
			if (text === undefined) return v;
			if (bareTextAdmitted(owner, property, text, ctx)) return text;
			return printVerbatimText(text, textLeafOfSlot(owner, property, text, ctx), ctx, kinds, storage);
		};
		out[property] = loosenAt(kind, property, Array.isArray(value) ? value.map(wrap) : wrap(value), ctx);
	}
	return out;
}

const BRANCH_MODEL_TYPES: ReadonlySet<string> = new Set(['branch', 'lexedPattern', 'envelope', 'polymorph', 'list']);

function expandSlotKinds(kinds: readonly string[], facts: ModelFacts, ctx: PrintContext): string[] {
	const out: string[] = [];
	const seen = new Set<string>();
	const visit = (kind: string): void => {
		if (seen.has(kind)) return;
		seen.add(kind);
		const subtypes = facts.subtypes[kind];
		if (subtypes !== undefined) {
			for (const subtype of subtypes) visit(subtype);
			return;
		}
		if (ctx.aliasKinds?.has(kind)) {
			for (const content of Object.values(ctx.slotKinds?.[kind] ?? {})) for (const k of content) visit(k);
			return;
		}
		out.push(kind);
	};
	for (const kind of kinds) visit(kind);
	return out;
}

function slotKindsAt(kind: string, property: string, ctx: PrintContext): readonly string[] | undefined {
	const kinds = ctx.slotKinds?.[kind]?.[property];
	return kinds === undefined || !isLoose(ctx) ? undefined : expandSlotKinds(kinds, ctx.facts, ctx);
}

function soleLeafKind(kinds: readonly string[], text: string, ctx: PrintContext): string | undefined {
	const matched = leafKindsForText(kinds, text, ctx);
	return matched.length === 1 ? matched[0] : undefined;
}

function bareTextAdmitted(kind: string, property: string, text: string, ctx: PrintContext): boolean {
	const kinds = slotKindsAt(kind, property, ctx);
	return kinds !== undefined && soleLeafKind(textCandidateKinds(kinds, ctx), text, ctx) !== undefined;
}

function textCandidateKinds(kinds: readonly string[], ctx: PrintContext): readonly string[] {
	return [...kinds, ...kinds.flatMap((k) => ctx.facts.textLeavesThrough[k] ?? [])];
}

function envelopeReaching(kinds: readonly string[], leaf: string, ctx: PrintContext): string | undefined {
	if (kinds.includes(leaf)) return undefined;
	return kinds.find((k) => ctx.facts.textLeavesThrough[k]?.includes(leaf) === true);
}

function readLeafBare(kind: string, text: string, ctx: PrintContext): boolean {
	const properties = Object.keys(ctx.slotKinds?.[kind] ?? {});
	return properties.length === 1 && bareTextAdmitted(kind, properties[0]!, text, ctx);
}

function loosenAt(kind: string, property: string, value: unknown, ctx: PrintContext): unknown {
	const loose = ctx.facts;
	const kinds = slotKindsAt(kind, property, ctx);
	if (kinds === undefined) return value;
	if (Array.isArray(value)) {
		return loose.slotMultiple[kind]?.[property] === true ? value.map((v) => loosenAt(kind, property, v, ctx)) : value;
	}
	if (!(value instanceof Printed)) return value;
	return loosenValue(value, kinds, loose.slotDefaults[kind]?.[property], ctx);
}

function admitsDirectly(kinds: readonly string[], node: Printed, facts: ModelFacts): boolean {
	if (node.kind !== undefined && kinds.includes(node.kind)) return true;
	return typeof node.$type === 'number' && kinds.some((k) => facts.kindIdOfName(k) === node.$type);
}

function buildsUntypedNode(kind: string, facts: ModelFacts): boolean {
	return facts.modelTypes[kind] !== 'enum' && !facts.unitKinds.has(kind);
}

function isFlatKind(kind: string, ctx: PrintContext): boolean {
	const hoisted = ctx.facts.hoistedKinds;
	return !hoisted.has(kind) && !hoisted.has(`_${kind}`) && ctx.irPathOfKind(kind)?.split('.').length === 2;
}

function listOptionsAreDefault(
	listKind: string,
	options: Record<string, unknown> | undefined,
	ctx: PrintContext
): boolean {
	if (options === undefined) return true;
	if (options.separator !== undefined) return false;
	if (options.delimiter === undefined) return true;
	if (typeof options.delimiter !== 'number') return false;
	const arm = ctx.delimiterArmOfId(options.delimiter);
	const byDefault = ctx.facts.listDefaults[listKind];
	return arm === byDefault || (arm === 'Delimiter.None' && byDefault === 'Delimiter.TrailingIfBroken');
}

function seatHoistedSlot(seatKind: string, facts: ModelFacts): string | undefined {
	const required = Object.entries(facts.slotRequired[seatKind] ?? {}).flatMap(([p, r]) => (r ? [p] : []));
	return required.length === 1 ? required[0] : undefined;
}

function hoistSeatElement(item: unknown, ctx: PrintContext): unknown {
	const seatKind = seatKindOf(item);
	if (seatKind === undefined || !isPlainObject(item) || '$type' in item) return item;
	const keys = Object.keys(item).filter(
		(k) => item[k] !== undefined && !(Array.isArray(item[k]) && item[k].length === 0)
	);
	return keys.length === 1 && seatHoistedSlot(seatKind, ctx.facts) === keys[0] ? item[keys[0]!] : item;
}

function kindTagSource(id: number, ctx: PrintContext): string {
	return printValue(id, ctx, 0);
}

function wrapSeatElement(item: unknown, ctx: PrintContext): unknown {
	const seatKind = seatKindOf(item);
	if (seatKind === undefined || !isPlainObject(item) || '$type' in item) return item;
	const wrapped = wrapTextLeaves(seatKind, item, ctx);
	if (!isLoose(ctx) || seatHoistedSlot(seatKind, ctx.facts) === undefined || !isPlainObject(wrapped)) return wrapped;
	const id = kindIdOf(seatKind, ctx.facts.kindIdOfName);
	return { $type: new Printed(id, kindTagSource(id, ctx), seatKind), ...wrapped };
}

function soleSlotKind(kind: string, ctx: PrintContext): string | undefined {
	const forwarded = ctx.facts.forwardsTo[kind];
	if (forwarded !== undefined) return forwarded;
	const slots = Object.values(ctx.slotKinds?.[kind] ?? {});
	return slots.length === 1 && slots[0]!.length === 1 ? slots[0]![0] : undefined;
}

function bareArrayItems(
	value: Printed,
	ctx: PrintContext
): { readonly listKind: string; readonly items: readonly unknown[] } | undefined {
	const elements = value.facts?.elements;
	if (elements !== undefined && value.kind !== undefined) {
		return listOptionsAreDefault(value.kind, elements.options, ctx)
			? { listKind: value.kind, items: elements.items }
			: undefined;
	}
	const inner = value.facts?.inner;
	if (!(inner instanceof Printed) || value.kind === undefined || inner.kind === undefined) return undefined;
	if (inner.kind !== soleSlotKind(value.kind, ctx)) return undefined;
	const innerElements = inner.facts?.elements;
	if (innerElements === undefined || inner.$_layout?.trivia !== undefined) return undefined;
	return listOptionsAreDefault(inner.kind, innerElements.options, ctx)
		? { listKind: inner.kind, items: innerElements.items }
		: undefined;
}

function listElementKinds(listKind: string, ctx: PrintContext): readonly string[] | undefined {
	const loose = ctx.facts;
	if (!isLoose(ctx)) return undefined;
	const seated = Object.values(ctx.seats?.[listKind]?.['*'] ?? {})
		.filter((seat) => seat.shape === 'elements')
		.map((seat) => seat.kind);
	const kinds = seated.length > 0 ? seated : loose.listElementKinds[listKind];
	return kinds === undefined ? undefined : expandSlotKinds(kinds, loose, ctx);
}

function contentSlotKinds(kind: string, ctx: PrintContext): readonly string[] | undefined {
	const loose = ctx.facts;
	const required = Object.entries(loose.slotRequired[kind] ?? {}).flatMap(([p, r]) => (r ? [p] : []));
	if (required.length !== 1 || loose.slotMultiple[kind]?.[required[0]!] === true) return undefined;
	const kinds = ctx.slotKinds?.[kind]?.[required[0]!];
	return kinds === undefined ? undefined : expandSlotKinds(kinds, loose, ctx);
}

function leafReachedThrough(target: string, text: string, ctx: PrintContext): string | undefined {
	const content = contentSlotKinds(target, ctx);
	return (
		(content === undefined ? undefined : soleLeafKind(content, text, ctx)) ??
		soleLeafKind(ctx.facts.bareAccepts[target] ?? [], text, ctx)
	);
}

function looseListElement(listKind: string, item: unknown, ctx: PrintContext): unknown {
	const kinds = listElementKinds(listKind, ctx);
	if (kinds === undefined || !(item instanceof Printed)) return item;
	return loosenValue(item, kinds, ctx.facts.slotDefaults[listKind]?.element, ctx);
}

function loosenValue(
	value: Printed,
	kinds: readonly string[],
	defaultArm: string | undefined,
	ctx: PrintContext
): unknown {
	const loose = ctx.facts;
	if (value.$_layout?.trivia !== undefined || value.kind === undefined) return value;
	const branch = kinds.filter((k) => BRANCH_MODEL_TYPES.has(loose.modelTypes[k] ?? ''));
	const target =
		branch.length === 1 ? branch[0] : defaultArm !== undefined && branch.includes(defaultArm) ? defaultArm : undefined;
	const array = bareArrayItems(value, ctx);
	if (array !== undefined && array.items.length > 0 && target === value.kind) {
		const { listKind, items } = array;
		const printed = items.map((item) =>
			printValue(looseListElement(listKind, hoistSeatElement(item, ctx), ctx), ctx, 0)
		);
		const bare = printed.length === 1 && !/^[{[]/.test(printed[0]!) ? printed[0]! : undefined;
		return new Printed(value.$type, bare ?? `[${printed.join(', ')}]`, value.kind, printed.join(', '), {
			elements: { items }
		});
	}
	const inner = value.facts?.inner;
	const innerText = inner instanceof Printed ? inner.facts?.text : undefined;
	if (
		inner instanceof Printed &&
		inner.kind !== undefined &&
		innerText !== undefined &&
		envelopeReaching(kinds, inner.kind, ctx) === value.kind &&
		soleLeafKind(textCandidateKinds(kinds, ctx), innerText, ctx) === inner.kind
	)
		return new Printed(value.$type, JSON.stringify(innerText), value.kind);
	if (
		inner instanceof Printed &&
		inner.kind !== undefined &&
		value.facts?.ownsList !== true &&
		!admitsDirectly(kinds, inner, loose) &&
		(buildsUntypedNode(inner.kind, loose) || !kinds.some((k) => ctx.enumKinds?.has(k)))
	) {
		const arms = branch.filter((b) => loose.bareAccepts[b]?.includes(inner.kind!));
		if (arms.length === 1 && arms[0] === value.kind) return loosenValue(inner, kinds, defaultArm, ctx);
	}
	if (typeof inner === 'number' && !kinds.some((k) => ctx.enumKinds?.has(k))) {
		const innerKind = ctx.kindNameFromId(inner);
		if (innerKind !== undefined && !admitsDirectly(kinds, new Printed(inner, '', innerKind), loose)) {
			const arms = branch.filter((b) => loose.bareAccepts[b]?.includes(innerKind));
			if (arms.length === 1 && arms[0] === value.kind) return new Printed(inner, printValue(inner, ctx, 0), innerKind);
		}
	}
	const text = value.facts?.text;
	if (text !== undefined && loose.modelTypes[value.kind] === 'pattern') {
		const admits = kinds.includes(value.kind)
			? soleLeafKind(kinds, text, ctx) === value.kind
			: target !== undefined && leafReachedThrough(target, text, ctx) === value.kind;
		if (admits) return new Printed(value.$type, JSON.stringify(text), value.kind);
	}
	const config = value.facts?.config;
	if (config !== undefined && ctx.nested === 'configs' && isFlatKind(value.kind, ctx)) {
		if (branch.length === 1 && branch[0] === value.kind) return new Printed(value.$type, config, value.kind);
		if (ctx.memberNameOfId(value.$type) !== undefined) {
			const tag = kindTagSource(value.$type, ctx);
			const keyed = config === '{}' ? `{ $type: ${tag} }` : config.replace(/^\{\n/, `{\n\t$type: ${tag},\n`);
			return new Printed(value.$type, keyed, value.kind);
		}
	}
	return value;
}

function wrapSeatedConfig(kind: string, config: unknown, ctx: PrintContext): unknown {
	let out = wrapTextLeaves(kind, config, ctx);
	const slots = ctx.seats?.[kind];
	if (slots === undefined || !isPlainObject(out)) return out;
	for (const [slotName, table] of Object.entries(slots)) {
		for (const seat of Object.values(table)) {
			const key = ctx.slotNameOf(kind, slotName);
			const value = (out as Record<string, unknown>)[key];
			if (seat.shape === 'elements') {
				if (!Array.isArray(value)) continue;
				out = {
					...(out as Record<string, unknown>),
					[key]: value.map((e) => (isPlainObject(e) ? wrapTextLeaves(seat.kind, e, ctx) : e))
				};
				continue;
			}
			if (seat.shape === 'forwarded') continue;
			if (seat.shape === 'tuple' && Array.isArray(value)) {
				const [first, ...rest] = value;
				if (isListOptions(first) && listOptionsAreDefault(seat.kind, first, ctx)) {
					out = { ...(out as Record<string, unknown>), [key]: rest };
				}
				continue;
			}
			if (isLoose(ctx) && seat.seated === true && isPlainObject(value)) {
				out = { ...(out as Record<string, unknown>), [key]: wrapTextLeaves(seat.kind, value, ctx) };
				continue;
			}
			if (seat.shape === 'flatten') continue;
			out = wrapTextLeaves(seat.kind, out, ctx);
		}
	}
	return out;
}

interface PlacedArg {
	readonly strict: unknown;
	readonly loose: unknown;
}

function placeDirectArg(kind: string, value: unknown, ctx: PrintContext): PlacedArg {
	const text = textLeafValue(value);
	const properties = Object.keys(ctx.slotKinds?.[kind] ?? {});
	const property = properties.length === 1 ? properties[0] : undefined;
	if (text === undefined) {
		return { strict: value, loose: property === undefined ? value : loosenAt(kind, property, value, ctx) };
	}
	if (properties.length === 0 && ctx.textLeafKinds?.has(kind)) return { strict: text, loose: text };
	const leaf = property === undefined ? undefined : textLeafOfSlot(kind, property, text, ctx);
	const kinds = property === undefined ? [] : (ctx.slotKinds?.[kind]?.[property] ?? []);
	const storage = property === undefined ? undefined : ctx.slotStorage?.[kind]?.[property];
	const strict = printVerbatimText(text, leaf, ctx, kinds, storage);
	return { strict, loose: readLeafBare(kind, text, ctx) ? text : strict };
}

function wrapDirectArg(kind: string, value: unknown, ctx: PrintContext): unknown {
	return placeDirectArg(kind, value, ctx).loose;
}

function camelCase(kind: string): string {
	return kind.replace(/^_+/, '').replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
}

function ownedListArgs(owner: string, value: unknown, ctx: PrintContext): string | undefined {
	if (!(value instanceof Printed) || value.kind === undefined || value.$_layout?.trivia !== undefined) return undefined;
	const elements = value.facts?.elements;
	if (elements === undefined || ctx.facts.forwardsTo[owner] !== value.kind || !ctx.facts.forwardsArguments.has(owner)) return undefined;
	return value.argsSource;
}

export type PrintingEntry = ((...args: unknown[]) => Printed | string) & { readonly kindId: number };

export function printingFactoryMap(
	realShapes: Record<string, FactoryShape>,
	kindIdOfName: (kind: string) => number | undefined,
	ctx: PrintContext
): Record<string, PrintingEntry> {
	const map: Record<string, PrintingEntry> = {};
	const kinds = Object.keys(realShapes);
	for (const kind of kinds) {
		const shape: FactoryShape = realShapes[kind]!;
		let path: string | undefined;
		const spelled = (): string => (path ??= builderOf(kind, ctx));
		const id = kindIdOf(kind, kindIdOfName);
		const publicName = kind.replace(/^_+/, '');
		const print = (...args: unknown[]): Printed | string => {
			if (ctx.aliasKinds?.has(kind)) {
				const content = args[0];
				if (content instanceof Printed) return content;
				return typeof content === 'number'
					? new Printed(content, printValue(content, ctx, 0), ctx.kindNameFromId(content))
					: printValue(content, ctx, 0);
			}
			switch (shape) {
				case 'constant':
					return new Printed(id, spelled(), kind);
				case 'nullary':
					return new Printed(id, `${spelled()}()`, kind, '');
				case 'text': {
					const text = String(args[0] ?? '');
					if (ctx.enumKinds?.has(kind)) {
						const member = ctx.memberIdOfText?.(text);
						return new Printed(id, member === undefined ? JSON.stringify(text) : printValue(member, ctx, 0), kind);
					}
					if (kind.startsWith('_')) return text;
					if (ctx.facts.unitKinds.has(kind))
						return new Printed(id, printValue(id, ctx, 0), kind);
					return new Printed(id, `${spelled()}(${JSON.stringify(text)})`, kind, undefined, { text });
				}
				case 'direct':
				case 'forwarded': {
					const target = ctx.facts.forwardsTo[kind];
					if (target !== undefined && ctx.irPathOfKind(target) === undefined && (realShapes[target] === 'spread' || realShapes[target] === 'elements')) {
						const argSource = args.map((a) => printValue(wrapDirectArg(target, a, ctx), ctx, 0)).join(', ');
						return new Printed(id, `${spelled()}(${argSource})`, kind, argSource, { elements: { items: args } });
					}
					const placed = placeDirectArg(kind, args[0], ctx);
					const value = placed.loose;
					const ownedList = ownedListArgs(kind, value, ctx);
					const valueSource =
						ownedList !== undefined
							? ownedList
							: value === undefined ? '' : printValue(value, ctx, 0);
					const optionsSource = isPlainObject(args[1]) ? printValue(args[1], ctx, 0) : undefined;
					const argSource =
						optionsSource === undefined
							? valueSource
							: `${valueSource === '' ? 'undefined' : valueSource}, ${optionsSource}`;
					return new Printed(id, `${spelled()}(${argSource})`, kind, argSource, {
						inner: placed.strict,
						ownsList: ownedList !== undefined
					});
				}
				case 'spread': {
					const { options, items: listed } = listArgs('spread', args);
					const items = listed.map((a) => wrapDirectArg(kind, a, ctx));
					const head = options === undefined ? [] : [printValue(options, ctx, 0)];
					const argSource = [...head, ...items.map((a) => printValue(a, ctx, 0))].join(', ');
					return new Printed(id, `${spelled()}(${argSource})`, kind, argSource, { elements: { options, items } });
				}
				case 'elements': {
					const { options, items: listed } = listArgs('elements', args);
					const items = listed.map((a) => wrapSeatElement(hoistSeatElement(wrapDirectArg(kind, a, ctx), ctx), ctx));
					const elements = items.map((a) => printValue(looseListElement(kind, a, ctx), ctx, 0));
					const head =
						options !== undefined && !listOptionsAreDefault(kind, options, ctx) ? [printListOptions(options, ctx)] : [];
					const argSource = [...head, ...elements].join(', ');
					return new Printed(id, `${spelled()}(${argSource})`, kind, argSource, { elements: { options, items } });
				}
				case 'config':
				default: {
					const wrapped = wrapSeatedConfig(kind, args[0] ?? {}, ctx);
					const configSource = printValue(wrapped, ctx, 0);
					const optionsSource = isPlainObject(args[1]) ? printValue(args[1], ctx, 0) : undefined;
					const argSource = optionsSource === undefined ? configSource : `${configSource}, ${optionsSource}`;
					const source =
						isLoose(ctx) && argSource === '{}' && optionsSource === undefined ? `${spelled()}()` : `${spelled()}(${argSource})`;
					const emptyCall = argSource === '{}' ? `${spelled()}()` : undefined;
					return new Printed(id, source, kind, argSource, { config: configSource, emptyCall });
				}
			}
		};
		const entry = (...args: unknown[]): Printed | string => (ctx.aliasKinds?.has(kind) ? print(...args) : withLeafWrites(print(...args), kind, shape, args, ctx));
		const printing: PrintingEntry = Object.assign(entry, { kindId: id });
		map[kind] = printing;
		if (!(publicName in map) && !kinds.includes(publicName)) map[publicName] = printing;
	}
	return map;
}

function constantsAsValues(
	map: Record<string, PrintingEntry>,
	shapes: Record<string, FactoryShape>,
	ctx: PrintContext
): Record<string, FactoryEntry> {
	const values: Record<string, FactoryEntry> = {};
	for (const [kind, entry] of Object.entries(map)) {
		if (shapes[kind] !== 'constant') values[kind] = entry;
		else if (ctx.irPathOfKind(kind) !== undefined) values[kind] = entry() as Printed;
	}
	return values;
}

export function printingIrSurface(map: Record<string, PrintingEntry>, ctx: PrintContext): IrSurface {
	const entries: Record<string, IrEntry> = {};
	for (const [kind, strict] of Object.entries(map)) {
		const path = ctx.irPathOfKind(kind);
		if (path === undefined) continue;
		const entry = mountable((...args: unknown[]) => strict(...args));
		mountArmPrinters(entry, path, kind, kind, strict.kindId, ctx, new Set([kind]));
		entries[kind] = entry;
	}
	return { entries, seats: ctx.seats ?? {}, modelTypes: ctx.facts.modelTypes, unitKinds: ctx.facts.unitKinds };
}

type MountablePrinter = ((...args: unknown[]) => Printed | string) & Record<string, unknown>;

function mountable(printer: (...args: unknown[]) => Printed | string): MountablePrinter {
	const mounts: Record<string, unknown> = {};
	return Object.assign(printer, mounts);
}

function mountArmPrinters(
	entry: MountablePrinter,
	path: string,
	hostKind: string,
	builtKind: string,
	id: number,
	ctx: PrintContext,
	visiting: ReadonlySet<string>
): void {
	for (const table of Object.values(ctx.seats?.[hostKind] ?? {})) {
		for (const seat of Object.values(table)) {
			if (seat.shape !== 'arm' || seat.mount === undefined || Object.hasOwn(entry, seat.mount)) continue;
			const mounted = mountable(mountPrinter(path, seat, hostKind, builtKind, id, ctx));
			entry[seat.mount] = mounted;
			if (!visiting.has(seat.kind)) {
				mountArmPrinters(
					mounted,
					`${path}.${seat.mount}`,
					seat.kind,
					builtKind,
					id,
					ctx,
					new Set([...visiting, seat.kind])
				);
			}
		}
	}
}

function mountPrinter(
	path: string,
	seat: Seat,
	hostKind: string,
	builtKind: string,
	id: number,
	ctx: PrintContext
): (...args: unknown[]) => Printed | string {
	return (...args: unknown[]): Printed => {
		const given = args.slice(0, args.findLastIndex((a) => a !== undefined) + 1);
		const printed = given.map((a) =>
			printValue(isPlainObject(a) ? wrapSeatedConfig(hostKind, a, ctx) : wrapDirectArg(seat.kind, a, ctx), ctx, 0)
		);
		const argSource = printed.join(', ');
		return new Printed(id, `${path}.${seat.mount!}(${argSource})`, builtKind, argSource);
	};
}

export function printFactorySource(
	root: ReadNodeLike,
	rootKind: string,
	artifacts: FactoryDispatchArtifacts,
	opts: FactoryDispatchOpts,
	ctx: PrintContext
): string {
	const printed = buildFactoryNodeFromReference(root, rootKind, artifacts, opts);
	if (!(printed instanceof Printed)) {
		throw new Error(`emit-factory-source: no factory for root kind '${rootKind}'`);
	}
	return printedSource(printed) + ownTriviaSuffix(printed, ctx);
}

import { readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { requireGrammarModule } from '../grammar-internals.ts';
import { readStdin } from '../read-stdin.ts';
import {
	buildReadHandle,
	loadKindNameFromId,
	loadLanguageForGrammar,
	loadNativeRender,
	loadNodeModel,
	readNodeOf,
	hydrateOf,
	materialize,
	slotAccessorOf,
	slotNameOf,
	treeParser,
	type ModelFullForm
} from '../validate/common.ts';
import { Delimiter } from '@sittir/model/delimiter';
import { invoke } from '../codegen-surface.ts';
import { languageByName } from '../languages.ts';
import { outputSpellingSites, refuseRespelledOutput } from './output-spellings.ts';
import type { GeneratedIdTables, GeneratedKindEntry } from '../codegen-surface.ts';
import { findEntryForLiteralText } from '@sittir/model/symbol-table';

function pascalCase(name: string): string {
	const c = camelCase(name.replace(/[^A-Za-z0-9_]+/g, '_'));
	return c.charAt(0).toUpperCase() + c.slice(1);
}

function withPublicNames<T>(record: Record<string, T>): Record<string, T> {
	const out: Record<string, T> = { ...record };
	for (const [kind, value] of Object.entries(record)) {
		const publicName = kind.replace(/^_+/, '');
		if (!(publicName in out)) out[publicName] = value;
	}
	return out;
}

function irPathResolver(builderPaths: Readonly<Record<string, readonly string[]>>, engine: string): (kind: string) => string | undefined {
	return (kind: string): string | undefined => {
		const path = builderPaths[kind] ?? builderPaths[`_${kind}`];
		return path === undefined ? undefined : `${buildPath(engine)}.${path.join('.')}`;
	};
}

function builderOf(kind: string, ctx: PrintContext): string {
	const path = ctx.irPathOfKind(kind);
	if (path === undefined) throw new Error(`factory source: '${kind}' has no builder on ${ctx.grammar}'s build surface`);
	return path;
}

interface TriviaTextContext {
	readonly kindNameFromId: (id: number) => string | undefined;
	readonly kindIdOfName: (kind: string) => number | undefined;
	readonly textLeafKinds: ReadonlySet<string>;
	readonly fullForms: Record<string, ModelFullForm>;
	readonly factoryFields: Record<string, readonly string[]>;
	readonly slotDefaults: Record<string, Record<string, string>>;
	readonly slotNameOf: (kind: string, slot: string) => string;
}

function blankRunKinds(kindIdByText: Readonly<Record<string, number>> | undefined): ReadonlySet<number> {
	return new Set(Object.entries(kindIdByText ?? {}).filter(([text]) => text.split('\n').length > 2).map(([, id]) => id));
}

function seatTableSides(node: unknown, layoutKinds: ReadonlySet<number>, blankRuns: ReadonlySet<number>, depth = 0): void {
	if (depth > 256) return;
	if (Array.isArray(node)) {
		for (const entry of node) seatTableSides(entry, layoutKinds, blankRuns, depth + 1);
		return;
	}
	if (!isPlainObject(node)) return;
	for (const [key, value] of Object.entries(node)) {
		if (isStorageKey(key)) seatTableSides(value, layoutKinds, blankRuns, depth + 1);
	}
	const kindOf = (entry: TriviaEntry): number => (typeof entry === 'number' ? entry : isPlainObject(entry) && typeof entry.$type === 'number' ? entry.$type : -1);
	const isLayout = (entry: TriviaEntry): boolean => layoutKinds.has(kindOf(entry));
	const kept = (entries: readonly TriviaEntry[] | undefined): readonly TriviaEntry[] | undefined => {
		const content = entries?.filter((entry, at) => !isLayout(entry) || (blankRuns.has(kindOf(entry)) && at > 0 && !isLayout(entries[at - 1]!)));
		return content === undefined || content.length === 0 ? undefined : content;
	};
	const sides = sidesOf(node);
	const leading = kept(sides?.leading);
	const trailing = kept(sides?.trailing);
	const inner = kept(sides?.inner);
	const trivia = {
		...(leading && { leading }),
		...(trailing && { trailing }),
		...(inner && { inner })
	};
	const layout = node.$_layout as { trivia?: ReadTrivia } | undefined;
	if (Object.keys(trivia).length === 0) {
		if (layout !== undefined) node.$_layout = { ...layout, trivia: undefined };
	} else node.$_layout = { ...layout, trivia };
}

function spellTriviaTree(node: unknown, ctx: TriviaTextContext, depth = 0): void {
	if (depth > 256) return;
	if (Array.isArray(node)) {
		for (const entry of node) spellTriviaTree(entry, ctx, depth + 1);
		return;
	}
	if (!isPlainObject(node)) return;
	for (const [key, value] of Object.entries(node)) {
		if (key.startsWith('_')) spellTriviaTree(value, ctx, depth + 1);
	}
	const layout = node.$_layout as { trivia?: ReadTrivia } | undefined;
	if (layout?.trivia === undefined) return;
	node.$_layout = {
		...layout,
		trivia: mapTriviaEntries(layout.trivia as TriviaSides<unknown>, (entries) => entries.map((entry) => spelledTriviaEntry(entry, ctx))) as ReadTrivia
	};
}

function spelledTriviaEntry(entry: unknown, ctx: TriviaTextContext): unknown {
	if (!isPlainObject(entry) || typeof entry.$text !== 'string' || typeof entry.$type !== 'number') return entry;
	if (Object.keys(entry).some((key) => key.startsWith('_'))) return entry;
	const kind = ctx.kindNameFromId(entry.$type);
	if (kind === undefined || ctx.textLeafKinds.has(kind)) return entry;
	const form = ctx.fullForms[kind];
	const field = ctx.factoryFields[kind]?.[0];
	const contentKind = field === undefined ? undefined : ctx.slotDefaults[kind]?.[ctx.slotNameOf(kind, field)];
	const contentId = contentKind === undefined ? undefined : ctx.kindIdOfName(contentKind);
	const interior = form === undefined ? undefined : fullFormInterior(entry.$text, form);
	if (interior === undefined || contentId === undefined) {
		throw new Error(
			`emit-factory-source: trivia '${kind}' reads as text only, and its full form cannot spell ${JSON.stringify(entry.$text)}`
		);
	}
	const { $text: _text, ...rest } = entry;
	return { ...rest, [`_${field}`]: { $type: contentId, $text: interior } };
}

function fullFormInterior(text: string, form: ModelFullForm): string | undefined {
	for (const open of form.open.texts) {
		for (const close of form.close.texts) {
			if (text.length >= open.length + close.length && text.startsWith(open) && text.endsWith(close)) {
				return text.slice(open.length, text.length - close.length);
			}
		}
	}
	return undefined;
}

interface SeatWalkContext {
	readonly kindNameFromId: (id: number) => string | undefined;
	readonly seats: SeatTable;
}

function seatFormTree(node: unknown, ctx: SeatWalkContext, depth = 0): void {
	if (depth > 256) return;
	if (Array.isArray(node)) {
		for (const entry of node) seatFormTree(entry, ctx, depth + 1);
		return;
	}
	if (!isPlainObject(node)) return;
	for (const [key, value] of Object.entries(node)) {
		if (key.startsWith('_')) seatFormTree(value, ctx, depth + 1);
	}
	seatFormChild(node, ctx);
}

function seatFormChild(node: Record<string, unknown>, mctx: SeatWalkContext): void {
	const kind = typeof node.$type === 'number' ? mctx.kindNameFromId(node.$type) : undefined;
	if (kind === undefined) return;
	const slots = mctx.seats[kind];
	if (slots === undefined) return;
	for (const [key, value] of Object.entries(node)) {
		if (!key.startsWith('_')) continue;
		const childKind = key.slice(1);
		for (const [slotName, table] of Object.entries(slots)) {
			if (table[childKind] === undefined && table[`_${childKind}`] === undefined) continue;
			if (slotName === childKind || node[`_${slotName}`] !== undefined) continue;
			node[`_${slotName}`] = value;
			delete node[key];
			return;
		}
	}
}

function catalogEntriesOf(tables: GeneratedIdTables | undefined): GeneratedKindEntry[] {
	const kindIds = tables?.kindIds;
	if (kindIds === undefined) return [];
	const rows = kindIds instanceof Map ? [...kindIds.entries()] : Object.entries(kindIds);
	return rows.map(([kind, value]) =>
		typeof value === 'number'
			? { kind, id: value }
			: {
					kind,
					id: value.id ?? -1,
					symbolName: value.parser?.symbolName,
					literalText: value.parser?.literalText,
					literalRule: value.parser?.literalRule,
					anon: value.parser?.anon
				}
	);
}

export interface EmitSurfaceOptions {
	readonly surface?: 'strict' | 'loose';
	readonly nested?: 'calls' | 'configs';
}

export interface EngineBinding {
	readonly engine: string;
	readonly descriptor: string;
}

export function engineBinding(grammar: string, fileTypes: readonly string[]): EngineBinding {
	const engine = fileTypes[0] ?? grammar;
	return { engine, descriptor: engine === grammar ? `${grammar}Language` : grammar };
}

function engineCall(descriptor: string, surface: Surface): string {
	return `${descriptor}.createEngine(${surface === 'strict' ? "{ api: 'strict' }" : ''})`;
}

export async function emitFactorySourceText(
	grammar: string,
	source: string,
	exportName: string,
	options: EmitSurfaceOptions = {}
): Promise<string> {
	const surface = options.surface ?? 'strict';
	const nested = options.nested ?? 'calls';
	using parser = treeParser(await loadLanguageForGrammar(grammar));
	using tree = parser.parse(source);
	if (tree.root.hasError) throw new Error(`emit-factory-source: the ${grammar} parse has errors`);
	const readNode = await readNodeOf(grammar);
	const hydrate = await hydrateOf(grammar);
	const handle = await buildReadHandle(grammar, source);
	const model = await loadNodeModel(grammar);
	const outputSites = outputSpellingSites(grammar, model);
	const types = await requireGrammarModule(grammar, 'types.ts');
	const displayNameFromId = await loadKindNameFromId(grammar);
	const kindNameFromId = (id: number): string => types.KIND_NAMES.get(id) ?? displayNameFromId(id);
	const idOfName = new Map<string, number>();
	for (const [id, name] of types.KIND_NAMES) {
		if (!idOfName.has(name)) idOfName.set(name, id);
		const display = displayNameFromId?.(id);
		if (display !== undefined && !idOfName.has(display)) idOfName.set(display, id);
	}
	const memberOf = (table: Record<number, string | number>, id: number): string | undefined =>
		typeof table[id] === 'string' ? (table[id] as string) : undefined;
	const catalog = catalogEntriesOf(await invoke('generatedMetadata', 'loadGeneratedIdTables', grammar));
	const { triviaFacts, querySlots } = await requireGrammarModule(grammar, 'utils.ts');
	const accessorOf = slotAccessorOf(querySlots, model, (id) => types.KIND_NAMES.get(id));
	const root = materialize(readNode(handle), accessorOf) as ReadNodeLike;
	seatTableSides(root, triviaFacts?.layout ?? new Set(), blankRunKinds(triviaFacts?.whitespace?.kindIdByText));
	seatFormTree(root, { kindNameFromId, seats: model.seats });
	const textLeafKinds = new Set(Object.keys(model.modelTypes).filter((k) => model.modelTypes[k] === 'pattern'));
	spellTriviaTree(root, {
		kindNameFromId,
		kindIdOfName: (kind) => idOfName.get(kind),
		textLeafKinds,
		fullForms: model.fullForms,
		factoryFields: model.factoryFields,
		slotDefaults: model.slotDefaults,
		slotNameOf: slotNameOf(model)
	});
	refuseRespelledOutput(root, { grammar, source, sites: outputSites, kindNameFromId, render: await loadNativeRender(grammar) });
	const leafFindings: string[] = [];
	const binding = engineBinding(grammar, (await languageByName(grammar)).fileTypes);
	const ctx: PrintContext = {
		grammar,
		engine: binding.engine,
		surface,
		nested,
		kindNameFromId,
		memberNameOfId: (id) => memberOf(types.TSKindId, id),
		blankKindId: BLANK_KIND_ID,
		irPathOfKind: irPathResolver(model.builderPaths, binding.engine),
		seats: model.seats,
		slotNameOf: slotNameOf(model),
		slotKinds: withPublicNames(model.slotKinds),
		textLeafKinds,
		leafPatterns: model.leafPatterns,
		leafFindings,
		enumKinds: new Set(Object.keys(model.modelTypes).filter((k) => model.modelTypes[k] === 'enum')),
		aliasKinds: new Set(Object.keys(model.modelTypes).filter((k) => model.modelTypes[k] === 'supertypeEnvelope')),
		slotStorage: withPublicNames(model.slotStorage),
		memberIdOfText: (text) => findEntryForLiteralText(catalog, text)?.id,
		source,
		delimiterArmOfId: (id) => {
			const member = Object.entries(Delimiter).find(([, bits]) => bits === id)?.[0];
			return member === undefined ? undefined : `Delimiter.${member}`;
		},
		facts: {
			modelTypes: model.modelTypes,
			subtypes: model.subtypes,
			slotRequired: model.slotRequired,
			slotMultiple: model.slotMultiple,
			slotDefaults: model.slotDefaults,
			bareAccepts: model.bareAccepts,
			textLeavesThrough: model.textLeavesThrough,
			forwardsTo: model.forwardsTo,
		forwardsArguments: model.forwardsArguments,
			listDefaults: model.listDefaults,
			listElementKinds: model.listElementKinds,
			hoistedKinds: model.hoistedKinds,
			unitKinds: model.unitKinds,
			kindIdOfName: (kind) => idOfName.get(kind)
		}
	};
	const factoryShapes: Record<string, FactoryShape> = withPublicNames(model.factoryShapes);
	const factoryMap = printingFactoryMap(model.factoryShapes, (kind) => idOfName.get(kind), ctx);
	const artifacts: FactoryDispatchArtifacts = {
		factoryMap: constantsAsValues(factoryMap, model.factoryShapes, ctx),
		surface: printingIrSurface(factoryMap, ctx),
		factoryShapes,
		fieldAliasMap: withPublicNames(model.fieldAliasMap),
		factoryFields: withPublicNames(model.factoryFields),
		factorySlots: withPublicNames(model.factorySlots),
		omitOptionDefaults: true
	};
	const rootKind = root.$type === undefined ? undefined : kindNameFromId(root.$type);
	if (!rootKind) throw new Error(`emit-factory-source: root kind id ${String(root.$type)} is not in the catalog`);
	const body = printFactorySource(root, rootKind, artifacts, { kindNameFromId, accessorOf, tree: handle, hydrate }, ctx);
	for (const finding of new Set(leafFindings)) process.stderr.write(`[emit-factory-source] leaf finding: ${finding}\n`);
	const used = new RegExp(`(?<![\\w.$"'\`])${binding.engine}\\.`).test(body);
	const engineStatement = `${used ? `const ${binding.engine} = ` : ''}await ${engineCall(binding.descriptor, surface)};`;
	const flags = surface === 'loose' ? ` --surface loose${nested === 'configs' ? ' --nested configs' : ''}` : '';
	return [
		`// @generated by \`sittir tool emit-factory-source${flags}\`; do not edit.`,
		`import ${binding.descriptor} from '@sittir/${grammar}';`,
		...(/\bDelimiter\b/.test(body) ? ["import { Delimiter } from '@sittir/common/utils';"] : []),
		'',
		engineStatement,
		'',
		`export function ${exportName}() {`,
		`\treturn ${body.replace(/\n/g, '\n\t')};`,
		'}',
		''
	].join('\n');
}

export interface EmitFactorySourceOptions extends EmitSurfaceOptions {
	readonly grammar: string;
	readonly file?: string;
	readonly source?: string;
	readonly exportName?: string;
	readonly out?: string;
}

const STDIN_FILE = '-';
const DEFAULT_EXPORT = 'rebuildSource';

export async function run(opts: EmitFactorySourceOptions): Promise<number> {
	if ((opts.file === undefined) === (opts.source === undefined)) {
		throw new Error('emit-factory-source: give exactly one of --file and --source');
	}
	const named = opts.file !== undefined && opts.file !== STDIN_FILE ? resolve(opts.file) : undefined;
	const source = opts.source ?? (named === undefined ? await readStdin() : readFileSync(named, 'utf8'));
	const exportName = opts.exportName ?? (named ? `rebuild${pascalCase(basename(named).replace(/\.[^.]+$/, ''))}` : DEFAULT_EXPORT);
	const printed = await emitFactorySourceText(opts.grammar, source, exportName, opts);
	if (opts.out) writeFileSync(resolve(opts.out), printed);
	else process.stdout.write(printed);
	return 0;
}
