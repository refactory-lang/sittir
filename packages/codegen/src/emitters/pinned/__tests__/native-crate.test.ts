import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { allGrammars, grammarPackage, nativeCrateDir, parserNameOf } from '../../../grammars.ts';
import { nativeCrateInput } from '../../native-crate.ts';
import { emitThroughPin } from './support.ts';

describe.skipIf(!isBootstrapped(bootstrapDir()))('the crate build script and root through the pinned builders', () => {
	for (const grammar of allGrammars()) {
		for (const module of ['build.rs', 'src/lib.rs'] as const) {
			it(`writes the ${grammar} crate's ${module}`, () => {
				const { text, diagnostics } = emitThroughPin(module, nativeCrateInput(grammar, parserNameOf(grammarPackage(grammar))));
				expect(diagnostics).toEqual([]);
				expect(text).toBe(readFileSync(join(nativeCrateDir(grammar), module), 'utf8'));
			});
		}
	}
});
