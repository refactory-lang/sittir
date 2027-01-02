import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PortableNodeModel } from '@semmetree/model/node-model-portable';
import { portableGrammars } from '@semmetree/codegen/bindings';
import { nodeModelPath } from '@semmetree/codegen/grammars';
import { PORTABLE_NODE_MODEL_FILE } from '@semmetree/model/grammars';

const CEILING: Readonly<Record<string, readonly string[]>> = {
	python: [],
	rust: [],
	typescript: []
};

const unbuildable = (grammar: string): string[] => {
	const model = JSON.parse(readFileSync(nodeModelPath(grammar, PORTABLE_NODE_MODEL_FILE), 'utf8')) as PortableNodeModel;
	return Object.entries(model.kinds)
		.flatMap(([kind, { slots = [] }]) => slots.filter((m) => m.path === null && m.spelled !== true && m.route !== 'delimiter').map((m) => `${kind}.${m.name}`))
		.sort();
};

describe('slots a portable build cannot reach', async () => {
	for (const grammar of await portableGrammars()) {
		it(`are exactly ${grammar}'s recorded ones: a new one is a regression, a fixed one leaves the list`, () => {
			expect(unbuildable(grammar)).toEqual(CEILING[grammar] ?? []);
		});
	}
});
