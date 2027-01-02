import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { LanguageSlots } from '@semmetree/types';
import rust from '@semmetree/rust';
import python from '@semmetree/python';
import typescript from '@semmetree/typescript';
import { createEngine } from '../src/create-engine.ts';
import { spanSlicer } from '../src/span.ts';
import { spanOf } from '../src/utils.ts';
import { identityOf } from './support/occurrences.ts';
import { hooks as rustHooks } from '../../rust/src/api.ts';
import { hooks as pythonHooks } from '../../python/src/api.ts';
import { hooks as typescriptHooks } from '../../typescript/src/api.ts';
import { slotRowsOf } from '@semmetree/model/slot-rows';

type Node = { readonly $type: number; readonly $_layout: { readonly at: { readonly $span: { readonly start: number; readonly end: number } } } };
type View = Iterable<Node> & { ofType(kind: number): View; where(condition: (c: Record<string, { eq(v: unknown): unknown; match(p: RegExp): unknown }>) => unknown): View };

const ORACLE_TIMEOUT = 60_000;

const source = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

const GRAMMARS = [
	['rust', () => createEngine(rust), rustHooks.slots, source('rust/crates/semmetree-core/src/query.rs')],
	['python', () => createEngine(python), pythonHooks.slots, `${source('docs/superpowers/probes/2026-10-13-node-flags/census.py')}\nfrom ..flags import census\n`],
	['typescript', () => createEngine(typescript), typescriptHooks.slots, source('packages/common/src/query.ts')]
] as const;

const at = (node: Node): string => identityOf(node);

const itemsRead = (node: Node, accessor: string): readonly unknown[] => {
	const value = (node as unknown as Record<string, () => unknown>)[accessor]!();
	return (Array.isArray(value) ? value : [value]).filter((item) => item !== undefined && item !== null && item !== false && item !== 0);
};

const textOf = (slice: ReturnType<typeof spanSlicer>, item: unknown): string | undefined => {
	if (typeof item === 'string') return item;
	const span = typeof item === 'object' && item !== null ? spanOf(item) : undefined;
	return span === undefined ? undefined : slice(span);
};

describe('a where over a slot selects the nodes its getter gives the slot', () => {
	it.each(GRAMMARS)('%s: every slot of every kind the source holds, natively as the getter reads it', async (_, engineOf, slots: LanguageSlots, text) => {
		const engine = await engineOf();
		const root = engine.parse(text) as unknown as { $query(): { $descendants: View } };
		const all = () => root.$query().$descendants;
		const byKind = new Map<number, Node[]>();
		for (const node of all()) byKind.set(node.$type, [...(byKind.get(node.$type) ?? []), node]);
		const slice = spanSlicer(text);
		const disagreements: string[] = [];
		let checked = 0;
		for (const [kind, nodes] of byKind) {
			for (const [accessor, , keyword] of slotRowsOf(slots, kind)) {
				const held = (node: Node) => itemsRead(node, accessor);
				const expected = nodes.filter((node) => held(node).length > 0).map(at);
				const native = (condition: Parameters<View['where']>[0]) => [...all().ofType(kind).where(condition)].filter((node) => node.$type === kind).map(at);
				const present = native((c) => (keyword === undefined ? c[accessor]!.match(/^/) : c[accessor]!.eq(true)));
				if (JSON.stringify(present) !== JSON.stringify(expected)) disagreements.push(`${kind}.${accessor}: read ${expected.length}, query ${present.length}`);
				const first = nodes.find((node) => held(node).length > 0);
				const firstText = keyword === undefined && first !== undefined ? textOf(slice, held(first)[0]) : undefined;
				if (firstText !== undefined && !native((c) => c[accessor]!.eq(firstText)).includes(at(first!))) disagreements.push(`${kind}.${accessor}: eq ${JSON.stringify(firstText)} misses ${at(first!)}`);
				checked++;
			}
		}
		expect(disagreements).toEqual([]);
		expect(checked).toBeGreaterThan(50);
	}, ORACLE_TIMEOUT);
});
