import { existsSync, readFileSync } from 'node:fs';
import type { PortableNodeModel } from '@semmetree/model/node-model-portable';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { grammarPackage, grammarPackages, semmetreeDirOf } from '../grammars.ts';
import { PORTABLE_NODE_MODEL_FILE } from '@semmetree/model/grammars';

function repeatedReads(grammar: string): string[] {
	const path = join(semmetreeDirOf(grammarPackage(grammar)), PORTABLE_NODE_MODEL_FILE);
	if (!existsSync(path)) return [];
	const model = JSON.parse(readFileSync(path, 'utf8')) as PortableNodeModel;
	return Object.entries(model.kinds).flatMap(([kind, { read = [] }]) => {
		const seen = new Set<string>();
		return read.flatMap(({ vocab, test }) => {
			const key = JSON.stringify([vocab, test]);
			if (!seen.has(key)) {
				seen.add(key);
				return [];
			}
			return [`${kind}: ${vocab}`];
		});
	});
}

describe('the portable node model', () => {
	for (const { name } of grammarPackages()) {
		it(`${name}: no kind lists two read entries with the same path and tests`, () => {
			expect(repeatedReads(name)).toEqual([]);
		});
	}
});
