import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, PACKAGES_DIR } from '../src/grammars.ts';

interface ModelNode {
	readonly kind: string;
	readonly irKey?: string;
	readonly modelType: string;
}

const TEXT_LEAF_MODELS: ReadonlySet<string> = new Set(['pattern', 'lexedPattern']);

function textLeafKeysOf(grammar: string): string[] {
	return readFileSync(join(PACKAGES_DIR, grammar, '.sittir', 'node-model.json5'), 'utf8')
		.split('\n')
		.filter((line) => line.startsWith('\t\t{"kind"'))
		.map((line) => JSON.parse(line.trim().replace(/,$/, '')) as ModelNode)
		.filter((node) => node.irKey !== undefined && TEXT_LEAF_MODELS.has(node.modelType))
		.map((node) => node.irKey!);
}

function optionRootsOf(grammar: string): ReadonlySet<string> {
	const types = readFileSync(join(PACKAGES_DIR, grammar, 'src', 'types.ts'), 'utf8');
	const map = /export interface OptionsHintMap \{\n([^]*?)\n\}/.exec(types)?.[1];
	if (map === undefined) throw new Error(`${grammar}: no OptionsHintMap in types.ts`);
	return new Set([...map.matchAll(/^\t(\w+): /gm)].map((match) => match[1]!));
}

describe.each(allGrammars())('%s: a text leaf has no layout inside it', (grammar) => {
	it('declares no option site for a kind whose model is a text leaf', () => {
		const roots = optionRootsOf(grammar);
		expect(textLeafKeysOf(grammar).filter((key) => roots.has(key))).toEqual([]);
	});
});
