import { beforeAll, describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { storageNodeOf } from '../../compiler/model/node-map.ts';
import type { NodeMap } from '../../compiler/types.ts';
import type { RenderOptionsEmitInput } from '../inputs/render-options.ts';
import { decidedKindOf, type DecidedKinds } from '../kind-id-rust.ts';
import { emitRenderModule, grammarRenderInputs } from '../render-module.ts';
import { runTemplateEmitter } from '../templates.ts';

const GRAMMARS = ['rust', 'typescript', 'python', 'go', 'java', 'csharp', 'regex', 'scm'] as const;
const SIDES = ['before', 'after'] as const;

interface Census {
	readonly options: RenderOptionsEmitInput;
	readonly pairs: readonly (readonly [number, number])[];
	readonly names: ReadonlyMap<number, string>;
}

const censuses = new Map<string, Census>();

function stampedPairs(nodeMap: NodeMap, decided: DecidedKinds): (readonly [number, number])[] {
	const pairs: (readonly [number, number])[] = [];
	for (const node of nodeMap.nodes.values()) {
		const stamped = node.kindId;
		if (stamped === undefined) continue;
		const shown = node.modelType === 'alias' ? [storageNodeOf(node)] : (node.foldedKinds ?? []).filter((folded) => folded !== node);
		for (const kind of shown) if (kind.kindId !== undefined && kind.kindId !== stamped) pairs.push([stamped, kind.kindId]);
	}
	for (const { display, grammarIds } of decided.folded) for (const grammar of grammarIds) pairs.push([display, grammar]);
	return pairs;
}

function armsOf(options: RenderOptionsEmitInput, kind: number, side: (typeof SIDES)[number]): number {
	const row = options.edgeRows[kind];
	const site = row === null || row === undefined ? undefined : options.edgeSites[row];
	return site === undefined ? 0 : (side === 'before' ? site.beforeBounds : site.afterBounds).length;
}

for (const grammar of GRAMMARS) {
	beforeAll(async () => {
		const { raw, nodeMap, kindEntries, generatedIdTables, renderRules, joins } = await emitReadyModel(grammar);
		const templates = runTemplateEmitter({ grammar, nodeMap, kindEntries, renderRules, joins });
		const emit = emitRenderModule(grammar, templates, nodeMap, generatedIdTables, { ...grammarRenderInputs(grammar, { renderRules, renderAs: raw.renderAs, options: raw.options, joins }), envelopePins: undefined });
		const names = new Map<number, string>();
		for (const node of nodeMap.nodes.values()) if (node.kindId !== undefined && !names.has(node.kindId)) names.set(node.kindId, node.kind);
		censuses.set(grammar, { options: emit.optionsInput, pairs: stampedPairs(nodeMap, decidedKindOf(nodeMap, { entries: kindEntries, folds: generatedIdTables.folds })), names });
	}, FULL_PIPELINE_TIMEOUT);
}

describe('a kind a record can be stamped with has its own boundary arms', () => {
	for (const grammar of GRAMMARS) {
		it(`${grammar}: on each side where the kind it shows has arms, the stamped kind has arms`, () => {
			const { options, pairs, names } = censuses.get(grammar)!;
			const name = (kind: number) => names.get(kind) ?? `#${kind}`;
			expect(pairs.length).toBeGreaterThan(0);
			const lacking = pairs.flatMap(([stamped, shown]) => SIDES.filter((side) => armsOf(options, shown, side) > 0 && armsOf(options, stamped, side) === 0).map((side) => `${name(stamped)} shows ${name(shown)}: ${side}`));
			expect([...new Set(lacking)].sort()).toEqual([]);
		});
	}
});
