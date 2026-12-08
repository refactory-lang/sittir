import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PORTABLE_NODE_MODEL_FILE, grammarPackage, grammarPackages, sittirDirOf } from '../grammars.ts';

interface PortableNodeModel {
	readonly kinds: Readonly<Record<string, { readonly read?: readonly { readonly vocab: string; readonly test: unknown }[] }>>;
}

function repeatedReads(grammar: string): string[] {
	const path = join(sittirDirOf(grammarPackage(grammar)), PORTABLE_NODE_MODEL_FILE);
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
