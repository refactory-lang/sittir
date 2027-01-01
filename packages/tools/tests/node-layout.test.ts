import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import type { NativeEngineLike } from '@semmetree/common/engine';
import { allGrammars } from '@semmetree/codegen/grammars';
import { ERROR_KIND_ID } from '@semmetree/model/error-kind';
import { layoutOf } from '../../common/src/node-data.ts';
import { languageByName } from '../src/languages.ts';
import { disposeNativeEngines, loadCorpusEntries, loadSlotAccessorOf, wrappedNodesOf } from '../src/validate/common.ts';
import { withTreeOf } from '../src/validate/stored-layout.ts';

afterAll(disposeNativeEngines);

const SIDES = ['leading', 'trailing', 'inner'] as const;

function namesNode(engine: NativeEngineLike, treeId: number, index: number): boolean {
	try {
		engine.triviaSide(treeId, index, 'leading');
		return true;
	} catch (error) {
		if (index > 0 && /names no node/.test((error as Error).message)) return false;
		throw error;
	}
}

function byParts(engine: NativeEngineLike, treeId: number, index: number): object {
	const trivia = Object.fromEntries(SIDES.map((side) => [side, engine.triviaSide(treeId, index, side)] as const).filter(([, entries]) => entries.length > 0));
	const [units, slots] = [engine.unitSides(treeId, index), engine.slotLayouts(treeId, index)];
	return { ...(Object.keys(trivia).length > 0 && { trivia }), ...(units.length > 0 && { units }), ...(slots.length > 0 && { slots }) };
}

describe.each(allGrammars())('%s: what a parsed node holds beside its slots', (grammar) => {
	it('is the same from one native call as from the three for its parts, on every node of the corpus', async () => {
		const withTree = await withTreeOf(grammar);
		const met = { nodes: 0, nothing: 0, lists: 0, texts: 0 };
		for (const { name, source } of loadCorpusEntries(grammar)) {
			withTree(source, (engine, treeId) => {
				for (let index = 0; namesNode(engine, treeId, index); index++) {
					const { flanks, trailing, text, written, withSides, ...parts } = engine.nodeLayout(treeId, index);
					expect(parts, `${name}, node ${index}`).toStrictEqual(byParts(engine, treeId, index));
					expect(flanks !== undefined, `flanks of ${name}, node ${index}`).toBe(index === 0);
					met.nodes++;
					if (trailing !== undefined) met.lists++;
					if (text !== undefined) met.texts++;
					if (written !== undefined) expect(written.end - written.start, `the bytes ${name}, node ${index}, writes`).toBeGreaterThan(0);
					if (withSides !== undefined) expect(JSON.stringify(parts.trivia), `an ERROR beside ${name}, node ${index}`).toContain(`"$type":${ERROR_KIND_ID}`);
					if (Object.keys(parts).length === 0) met.nothing++;
				}
			});
		}
		expect(met.nothing).toBeGreaterThan(0);
		expect(met.lists > 0, 'neither scm nor regex has a list with a separator').toBe(!['scm', 'regex'].includes(grammar));
		expect(met.nodes > met.nothing, 'regex has no comments and no list layout to store').toBe(grammar !== 'regex');
		expect(met.texts > 0, 'only a C# directive keeps its text').toBe(grammar === 'csharp');
	});

	it('is absent for the same parts and sides in both storages', async () => {
		const language = await languageByName(grammar);
		const accessorOf = await loadSlotAccessorOf(grammar);
		using objects = await createEngine(language, { nodeStorage: 'object' });
		using arena = await createEngine(language, { nodeStorage: 'arena' });
		const presentIn = (engine: typeof objects, source: string): string[] =>
			wrappedNodesOf(engine.parse(source), accessorOf).map((node) => {
				const { flanks: _onlyInObjectStorage, written: _alsoOnlyThere, withSides: _asThat, trailing: _inTheDelimiterInArenaStorage, ...layout } = layoutOf(node);
				return [...Object.keys(layout), ...Object.keys(layout.trivia ?? {})].sort().join(' ');
			});
		for (const { name, source } of loadCorpusEntries(grammar)) expect(presentIn(arena, source), name).toEqual(presentIn(objects, source));
	});
});
