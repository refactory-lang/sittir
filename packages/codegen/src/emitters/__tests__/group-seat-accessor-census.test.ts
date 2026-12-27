import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';
import { beforeAll, describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@sittir/model/timeouts';
import { readFileSync } from 'node:fs';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { constructorHolderOf } from '../../compiler/model/factories.ts';
import { isFoldedCopy } from '../../compiler/model/node-map.ts';
import { elementConfigsOf, groupSeatHints, itemsElementConfigOf, listSlotHints, wrappedItemLists } from '../factories.ts';

const read = (grammar: string, file: string): string => readFileSync(`packages/${grammar}/src/${file}`, 'utf8');

const typeSources = (grammar: string): string => read(grammar, 'types.ts') + read(grammar, 'types-internal.ts');

const FLAT_STAMP = '$flat:';

const topLevelParts = (source: string, start: number): readonly string[] => {
	const parts: string[] = [];
	let depth = 0;
	let from = start;
	for (let at = start; ; at++) {
		const char = source[at]!;
		if (char === '<' || char === '{') depth++;
		else if (char === '>' || char === '}') depth--;
		else if (depth === 0 && (char === '|' || char === ';')) {
			parts.push(source.slice(from, at));
			if (char === ';') return parts.map((part) => part.trim()).filter((part) => part !== '');
			from = at + 1;
		}
	}
};

const normalizeStamp = (stamp: string): string => stamp.replace(/\s+/g, '').replace(/['"]/g, '').replace(/;\}/g, '}');

const flatStamps = (source: string): ReadonlyMap<string, readonly string[]> =>
	new Map(
		[...source.matchAll(/export interface (\w+) \{/g)].flatMap((match) => {
			const body = source.slice(match.index, source.indexOf('\n}\n', match.index));
			const at = body.indexOf(FLAT_STAMP);
			return at < 0 ? [] : [[match[1]!, topLevelParts(body, at + FLAT_STAMP.length).map(normalizeStamp)] as const];
		})
	);

const GRAMMARS = ['rust', 'python', 'typescript'] as const;
const nodeMaps: Record<string, Awaited<ReturnType<typeof emitReadyModel>>['nodeMap']> = {};
const kindEntriesOf: Record<string, readonly KindEnumEntry[]> = {};

for (const grammar of GRAMMARS) {
	beforeAll(async () => {
		const { nodeMap, kindEntries } = await emitReadyModel(grammar);
		nodeMaps[grammar] = nodeMap;
		kindEntriesOf[grammar] = kindEntries;
	}, FULL_PIPELINE_TIMEOUT);
}

describe('a group seat flattens exactly the group fields its config surface names', () => {
	for (const grammar of GRAMMARS) {
		it(`${grammar}: the seats the model finds are the interfaces stamped $flat and the nodes that seat one`, () => {
			const nodeMap = nodeMaps[grammar]!;
			const seated = [...nodeMap.nodes.values()].flatMap((node) => {
				const hints = groupSeatHints(node, nodeMap, kindEntriesOf[grammar]!);
				return hints.length === 0 ? [] : [{ node, hints }];
			});
			expect(seated.length).toBeGreaterThan(0);
			const stamps = flatStamps(typeSources(grammar));
			expect([...stamps.keys()].sort()).toEqual(seated.map(({ node }) => node.typeName).sort());
			for (const { node, hints } of seated) {
				expect(stamps.get(node.typeName), node.kind).toEqual(
					hints.map((hint) => {
						const keys = hint.keys.map((key) => `readonly${key.name}:${key.field}`).join(';');
						return `FlatHint<${hint.slot},T.${hint.group},{${keys}},${hint.optional}>`;
					})
				);
				const slots = 'slots' in node ? node.slots.map((slot) => slot.propertyName) : [];
				for (const hint of hints) {
					const taken = new Set([
						...slots.filter((slot) => slot !== hint.slot),
						...hints.filter((other) => other !== hint).flatMap((other) => other.keys.map((key) => key.field))
					]);
					for (const key of hint.keys) {
						expect(key.name, `${node.kind}.${hint.slot}.${key.field}`).toBe(
							taken.has(key.field) ? `${hint.slot}${key.field.charAt(0).toUpperCase()}${key.field.slice(1)}` : key.field
						);
					}
				}
			}
			const hints = seated.flatMap(({ hints }) => hints);
			const keyed = hints.filter((hint) => hint.keys.length > 0);
			const readerSites = (source: string): readonly number[] => [...source.matchAll(/const readGroup_\w+ = /g)].map((match) => match.index);
			for (const file of ['factories/objects.ts', 'factories/records.ts']) {
				expect(readerSites(read(grammar, file)), file).toHaveLength(keyed.length);
			}
			const wrap = read(grammar, 'wrap.ts');
			expect(readerSites(wrap), 'object wraps').toHaveLength(keyed.length);
			const keyReads = [...wrap.matchAll(/return groupField\(viewSlot<T\.\w+ \| undefined>\(this, [^)]*\), '\w+'\);/g)];
			expect(keyReads, 'record views').toHaveLength(hints.flatMap((hint) => hint.keys).length);
		});
	}
});

describe('an elements seat sets the element config objects its config surface takes', () => {
	for (const grammar of GRAMMARS) {
		it(`${grammar}: every seat is stamped on its slot hint and applied where its setter is built, as is every list's item wrapper`, () => {
			const nodeMap = nodeMaps[grammar]!;
			const types = typeSources(grammar);
			const seats = [...nodeMap.nodes.values()].filter((node) => !isFoldedCopy(node)).flatMap((node) =>
				elementConfigsOf(node, nodeMap).map((fact) => ({ node, fact }))
			);
			const compact = (text: string): string => text.replace(/\s+/g, '');
			for (const { node, fact } of seats) {
				const block = compact(types.slice(types.indexOf(`export interface ${node.typeName} {`), types.indexOf('\n}\n', types.indexOf(`export interface ${node.typeName} {`))));
				expect(block, `${node.kind}.${fact.slot}`).toMatch(new RegExp(`readonly${fact.slot}:SlotHint<[\\s\\S]*?,(?:true|false),(?:true|false),T\\.${fact.group}\\.Config>;`));
			}
			const wrappedOnly = wrappedItemLists(nodeMap, kindEntriesOf[grammar]!).filter(({ list }) => elementConfigsOf(list, nodeMap).length === 0);
			const seatCalls = (file: string): number => [...read(grammar, file).matchAll(/\b(?:withElementsSeat|elementsWith)\(/g)].length;
			expect(seatCalls('factories/objects.ts')).toBe(seats.length + wrappedOnly.length);
			expect(seatCalls('wrap.ts')).toBe(seats.length + wrappedOnly.length);
		});

		it(`${grammar}: every slot that holds a list carries its held kind's element config`, () => {
			const nodeMap = nodeMaps[grammar]!;
			const carried = [...nodeMap.nodes.values()]
				.flatMap((node) => listSlotHints(node, { nodeMap }, kindEntriesOf[grammar]!))
				.filter((hint) => itemsElementConfigOf(constructorHolderOf(hint.arrays?.holder ?? hint.holder, hint.arrays?.kind ?? hint.kind, nodeMap).kind, nodeMap) !== undefined);
			for (const file of ['wrap.ts', 'factories/objects.ts']) {
				const specs = [...read(grammar, file).matchAll(/element:\s*\{\s*keys:/g)];
				expect(specs).toHaveLength(carried.length);
			}
		});
	}
});
