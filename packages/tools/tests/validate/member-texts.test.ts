import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { emitReadyModel } from '../../../codegen/src/__tests__/helpers/emit-ready-model.ts';
import { isMultiple, storageNodeOf } from '../../../codegen/src/compiler/model/node-map.ts';
import { kindEnumTextIdPairs, shadowedSlotTexts } from '../../../codegen/src/emitters/shared.ts';
import { calleeOf, type Builder, GRAMMARS, outcomeOf, refusals } from './typed-calls.ts';

const naming = (outcome: string): boolean => outcome.includes('is an enum member');

describe.each(GRAMMARS)('the text of an enum member or a reserved word given to a loose builder (%s)', (grammar) => {
	it('is refused by a verifying engine wherever the types refuse it, and nowhere else', async () => {
		const { nodeMap, kindEntries } = await emitReadyModel(grammar);
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using verifying = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		using plain = await createEngine(lang, { nodeStorage: 'object' });
		const taken: string[] = [];
		const overRefused: string[] = [];
		const unnamed = new Map<string, readonly [config: string, slot: string, text: string]>();
		const words = new Set(Object.values(nodeMap.reservedWordsets).flat());
		let named = 0;
		for (const [kind, node] of nodeMap.nodes) {
			const [checked, unchecked] = [verifying, plain].map((engine) => (engine.build as unknown as Record<string, Builder | undefined>)[calleeOf(node.typeName)]);
			if (typeof checked !== 'function' || typeof unchecked !== 'function') continue;
			const { slots } = storageNodeOf(node);
			for (const slot of slots) {
				const refused = new Set(shadowedSlotTexts(kind, slot, nodeMap, kindEntries));
				for (const word of words) {
					const outcome = outcomeOf(() => checked({ [slot.propertyName]: isMultiple(slot) ? [word] : word }));
					if (!refused.has(word) && outcome.includes(`'${word}' is a reserved word`)) {
						const config = `T.${node.typeName}.LooseConfig`;
						const value = 'null as never as string';
						unnamed.set(`${calleeOf(node.typeName)}.${slot.propertyName}`, [config, `At<${config}, '${slot.propertyName}'>`, isMultiple(slot) ? `[${value}]` : `(${value})`]);
					}
				}
				for (const text of new Set([...refused, ...kindEnumTextIdPairs(slot, nodeMap, kindEntries).map(([member]) => member)])) {
					const inputs: unknown[] = [{ [slot.propertyName]: isMultiple(slot) ? [text] : text }, ...(slots.length > 1 ? [] : isMultiple(slot) ? [text, [text]] : [text])];
					for (const input of inputs) {
						const outcome = outcomeOf(() => checked(input));
						const what = `${calleeOf(node.typeName)}(${JSON.stringify(input)}) ${outcome}`;
						if (naming(outcome)) named++;
						if (refused.has(text) && !outcome.startsWith('throws: ')) taken.push(what);
						if (!refused.has(text) && naming(outcome) && !naming(outcomeOf(() => unchecked(input)))) overRefused.push(what);
					}
				}
			}
		}
		expect(taken).toEqual([]);
		expect(overRefused).toEqual([]);
		const call = (what: string, text: string) => ({ what, text, build: () => undefined });
		const places = [...unnamed].map(([what, [config, slot, text]]) => ({ config: call(what, `null as never as ${config};`), slot: call(what, `(null as never as ${slot}) satisfies never;`), text: call(what, `${text} satisfies ${slot};`) }));
		const errors = places.length === 0 ? new Set() : refusals(grammar, places.flatMap(({ config, slot, text }) => [config, slot, text]));
		expect(places.filter(({ config, slot }) => errors.has(config) || !errors.has(slot)).map(({ config }) => config.what)).toEqual([]);
		expect(places.filter(({ text }) => !errors.has(text)).map(({ text }) => text.what)).toEqual([]);
		if (['rust', 'typescript', 'java', 'csharp', 'go'].includes(grammar)) expect(named).toBeGreaterThan(0);
	}, 240_000);
});
