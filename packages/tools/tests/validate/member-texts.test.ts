import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { emitReadyModel } from '../../../codegen/src/__tests__/helpers/emit-ready-model.ts';
import { isMultiple, storageNodeOf } from '../../../codegen/src/compiler/model/node-map.ts';
import { kindEnumTextIdPairs, shadowedSlotTexts } from '../../../codegen/src/emitters/shared.ts';
import { calleeOf, type Builder, GRAMMARS, outcomeOf } from './typed-calls.ts';

const TAKES_NO_TEXT: Readonly<Record<string, readonly string[]>> = { typescript: ['tryStatement.handlers'] };
const naming = (outcome: string): boolean => outcome.includes('is an enum member');

describe.each(GRAMMARS)('the text of an enum member or a reserved word given to a loose builder (%s)', (grammar) => {
	it('is refused by a verifying engine wherever the types refuse it, and nowhere else', async () => {
		const { nodeMap, kindEntries } = await emitReadyModel(grammar);
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using verifying = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		using plain = await createEngine(lang, { nodeStorage: 'object' });
		const taken: string[] = [];
		const overRefused: string[] = [];
		const untyped = new Set<string>();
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
					if (!refused.has(word) && outcome.includes(`'${word}' is a reserved word`)) untyped.add(`${calleeOf(node.typeName)}.${slot.propertyName}`);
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
		expect([...untyped]).toEqual(TAKES_NO_TEXT[grammar] ?? []);
		if (['rust', 'typescript', 'java', 'csharp', 'go'].includes(grammar)) expect(named).toBeGreaterThan(0);
	}, 240_000);
});
