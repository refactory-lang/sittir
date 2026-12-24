import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bootstrapDir } from '../bootstrap/bootstrap.ts';
import { loadPinnedBuild } from '../bootstrap/pinned.ts';

export type RebuildLanguage = 'typescript' | 'rust';

export interface RebuildFileInput {
	readonly language: RebuildLanguage;
	readonly source: string;
}

export interface RebuiltFileItem {
	readonly source: string;
	readonly result: { readonly rendered: string } | { readonly refused: string };
}

interface PinnedNode {
	readonly $type: number;
	readonly [accessor: string]: unknown;
}

type SlotRow = readonly [accessor: string, ...rest: readonly unknown[]];

interface PinnedEngine {
	parse(source: string, options: { readonly depth: number; readonly errors: 'throw' }): PinnedNode;
	render(node: unknown): { toString(): string };
	readonly kinds: Readonly<Record<number, string>>;
	readonly build: Readonly<Record<string, unknown>>;
}

interface Span {
	readonly start: number;
	readonly end: number;
}

interface Surface {
	readonly engine: PinnedEngine;
	readonly spanOf: (node: object) => Span | undefined;
	readonly slots: Readonly<Record<number, readonly SlotRow[]>>;
	readonly slice: (span: Span) => string;
}

class Refusal extends Error {}

const isTagged = (value: unknown): value is { readonly $type: number } => typeof value === 'object' && value !== null && !Array.isArray(value) && '$type' in value && typeof (value as { $type: unknown }).$type === 'number' && Object.getPrototypeOf(value) === Object.prototype;

const isBag = (value: unknown): value is { readonly $type: number } => isTagged(value) && !('$render' in value);

const isNode = (value: unknown): value is PinnedNode => typeof value === 'object' && value !== null && '$type' in value;

const camel = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);

async function surfaceOf(language: RebuildLanguage, source: string): Promise<Surface> {
	const pinned = await loadPinnedBuild();
	const options = { nodeStorage: 'arena' } as const;
	const engine = (language === 'rust' ? await pinned.common.createEngine(pinned.rust.default, options) : await pinned.common.createEngine(pinned.typescript.default, options)) as unknown as PinnedEngine;
	const utils = (await import(pathToFileURL(join(bootstrapDir(), 'packages', language, 'dist/utils.js')).href)) as { readonly querySlots: Surface['slots'] };
	return { engine, spanOf: pinned.utils.spanOf, slots: utils.querySlots, slice: pinned.common.spanSlicer(source) };
}

function read(node: PinnedNode, accessor: string): unknown {
	const held = node[accessor];
	return typeof held === 'function' ? (held as () => unknown).call(node) : held;
}

function spelled(value: PinnedNode, kind: string, surface: Surface): string {
	const span = surface.spanOf(value);
	if (span === undefined) throw new Refusal(`${kind} has no span to spell`);
	return surface.slice(span);
}

function rebuild(value: unknown, surface: Surface): unknown {
	if (Array.isArray(value)) return value.map((element) => rebuild(element, surface));
	if (!isNode(value)) return value;
	const kind = String(surface.engine.kinds[value.$type]);
	const builder = surface.engine.build[camel(kind)];
	const rows = surface.slots[value.$type] ?? [];
	if (typeof builder !== 'function') return rows.length === 0 ? spelled(value, kind, surface) : { $type: value.$type, ...configOf(value, rows, surface) };
	if (rows.length === 0) return (builder as (text: string) => unknown)(spelled(value, kind, surface));
	if (rows.length === 1 && rows[0]?.[0] === 'items') {
		const elements = rebuild(read(value, 'items') ?? [], surface) as unknown[];
		return (builder as (...elements: unknown[]) => unknown)(...elements);
	}
	const config = configOf(value, rows, surface);
	const held = Object.values(config);
	if (rows.length === 1 && held.length === 0) return (builder as () => unknown)();
	if (rows.length === 1 && held.length === 1 && typeof held[0] === 'string') return (builder as (text: string) => unknown)(held[0]);
	if (rows.length === 1 && held.length === 1 && isTagged(held[0])) return (builder as (arm: object) => unknown)(held[0]);
	return (builder as (config: object) => unknown)({ ...hoistedOf(value, rows, held), ...config });
}

function hoistedOf(parent: PinnedNode, rows: readonly SlotRow[], held: readonly unknown[]): Record<string, unknown> {
	const entries = held.filter(isBag).flatMap((child) => Object.entries(child));
	return Object.fromEntries(entries.filter(([key]) => typeof parent[key] === 'function' && !rows.some(([accessor]) => accessor === key)));
}

function configOf(value: PinnedNode, rows: readonly SlotRow[], surface: Surface): Record<string, unknown> {
	const config: Record<string, unknown> = {};
	for (const row of rows) {
		const held = read(value, row[0]);
		if (held !== undefined) config[row[0]] = rebuild(held, surface);
	}
	return config;
}

export function rebuiltItem(source: string, rendered: () => string): RebuiltFileItem {
	try {
		return { source, result: { rendered: rendered() } };
	} catch (error) {
		return { source, result: { refused: error instanceof Error ? error.message.split('\n', 1).join('') : String(error) } };
	}
}

export async function rebuildFileInProcess({ language, source }: RebuildFileInput): Promise<RebuiltFileItem[]> {
	const surface = await surfaceOf(language, source);
	const root = surface.engine.parse(source, { depth: Infinity, errors: 'throw' });
	const items = (surface.slots[root.$type] ?? []).flatMap((row) => {
		const held = read(root, row[0]);
		return Array.isArray(held) ? (held as unknown[]) : [];
	});
	return items.map((item) => {
		const text = isNode(item) ? surface.slice(surface.spanOf(item) ?? { start: 0, end: 0 }) : String(item);
		return rebuiltItem(text, () => String(surface.engine.render(rebuild(item, surface))));
	});
}
