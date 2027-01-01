import { describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { evaluate } from '../../dsl/evaluate.ts';
import { linkPredicted } from '../../__tests__/helpers/linked.ts';
import { normalizeGrammar } from '../normalize.ts';
import { assemble, AssembleCtx, hydrateSlotRefs } from '../assemble.ts';
import { predictionRecords } from '../diagnostics/grammar-diagnostics.ts';
import type { RawGrammar } from '../types.ts';
import { AbstractAssembledCompound, type AssembledNonterminal, type AssembledSupertype, isNodeRef, storageNodeOf } from '../model/node-map.ts';
import { NO_FILE_TYPES } from '@semmetree/model/upstream-file-types';

async function evaluateSource(source: string): Promise<RawGrammar> {
	const dir = mkdtempSync(resolve(tmpdir(), 'semmetree-hydrate-slot-refs-'));
	const entry = resolve(dir, 'grammar.js');
	writeFileSync(entry, source, 'utf8');
	try {
		return await evaluate(entry, NO_FILE_TYPES);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

const containerGrammar = (members: string) => `module.exports = grammar({
  name: "dr",
  supertypes: ($) => [$._container],
  rules: {
    root: ($) => $._container,
    _container: ($) => choice(${members}),
    visible: ($) => "v",
    other: ($) => "o"
  }
});\n`;

describe('dangling internal refs', () => {
	it('a name the grammar never defines is a prediction record, and link refuses the grammar', async () => {
		const raw = await evaluateSource(containerGrammar('$.visible, $.ghost'));
		expect(predictionRecords(raw)).toEqual([
			expect.objectContaining({ code: 'dangling-internal-ref', canProceed: false, details: { targetName: 'ghost' } })
		]);
		expect(() => linkPredicted(raw)).toThrow(/no id tables can be predicted/);
	});

	it('hydrate throws on a reference to a kind absent from the node map, naming it', async () => {
		const raw = await evaluateSource(containerGrammar('$.visible, $.other'));
		const nodeMap = assemble(AssembleCtx.from(normalizeGrammar(linkPredicted(raw))));
		nodeMap.nodes.delete('other');
		expect(() => hydrateSlotRefs(nodeMap, { inline: new Set(raw.inline), grammar: 'dr' })).toThrow(/'other'/);
	});

	it('hydrate throws on a variant whose owner is absent from the node map, naming the owner', async () => {
		const raw = await evaluateSource(containerGrammar('$.visible, $.other'));
		const nodeMap = assemble(AssembleCtx.from(normalizeGrammar(linkPredicted(raw))));
		const container = nodeMap.nodes.get('_container') as AssembledSupertype;
		Object.assign(container.subtypes[0]!, { variant: 'seen', variantOf: 'ghost' });
		expect(() => hydrateSlotRefs(nodeMap, { inline: new Set(raw.inline), grammar: 'dr' })).toThrow(/'ghost'/);
		expect(() => hydrateSlotRefs(nodeMap, { inline: new Set(['ghost']), grammar: 'dr' })).not.toThrow();
		expect(() => hydrateSlotRefs(nodeMap, { spliced: new Set(['ghost']), grammar: 'dr' })).not.toThrow();
	});

	it('hydrate skips a kind assemble dropped with a shape record', async () => {
		const raw = await evaluateSource(containerGrammar('$.visible, $.other'));
		const nodeMap = assemble(AssembleCtx.from(normalizeGrammar(linkPredicted(raw))));
		nodeMap.nodes.delete('other');
		expect(() =>
			hydrateSlotRefs(nodeMap, { inline: new Set(raw.inline), reportedAbsentNames: new Set(['other']), grammar: 'dr' })
		).not.toThrow();
	});
});

describe('the names of a slot', () => {
	const NAMES = ['storageName', 'name', 'propertyName', 'paramName', 'parseNames'] as const;
	const assembled = async () => {
		const raw = await evaluateSource(`module.exports = grammar({
  name: "dr",
  rules: {
    root: ($) => repeat($.pair),
    pair: ($) => seq(field("left_side", $.visible), "=", $.other, repeat($.visible)),
    visible: ($) => /v+/,
    other: ($) => /o+/
  }
});\n`);
		const nodeMap = assemble(AssembleCtx.from(normalizeGrammar(linkPredicted(raw))));
		const slots = [...nodeMap.nodes.values()].flatMap((node) => {
			const storage = storageNodeOf(node);
			return storage instanceof AbstractAssembledCompound ? [...storage.slots] : [];
		});
		return { nodeMap, slots, hydrate: () => hydrateSlotRefs(nodeMap, { inline: new Set(raw.inline), grammar: 'dr' }) };
	};
	const namesOf = (slot: AssembledNonterminal) => NAMES.map((name) => slot[name]);

	it('are worked out once its references are hydrated, and asked of its values no more', async () => {
		const { slots, hydrate } = await assembled();
		const before = slots.map(namesOf);
		hydrate();
		let asked = 0;
		for (const slot of slots) {
			const { values } = slot;
			Object.defineProperty(slot, 'values', { get: () => (asked++, values) });
		}
		expect(slots.length).toBeGreaterThan(2);
		expect(slots.map(namesOf)).toEqual(before);
		expect(asked).toBe(0);
	});

	it('follow its values until then', async () => {
		const { nodeMap, slots, hydrate } = await assembled();
		const slot = slots.find(({ name }) => name === 'other')!;
		const ref = slot.values.find(isNodeRef)!;
		Object.assign(ref, { node: nodeMap.nodes.get('visible') });
		expect(slot.name).toBe('visible');
		hydrate();
		expect(slot.name).toBe('visible');
	});
});
