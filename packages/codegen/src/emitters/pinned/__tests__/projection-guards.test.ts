import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PORTABLE_PROJECT_FILE } from '@sittir/model/grammars';
import { grammarPackages } from '../../../grammars.ts';

const CONSTANT_HOLD = /const (held\d+) = (true|false);/g;

describe('a projection binds only the holds it has to test', () => {
	for (const pkg of grammarPackages()) {
		const path = join(pkg.dir, 'src', PORTABLE_PROJECT_FILE);
		it.skipIf(!existsSync(path))(`${pkg.name}: no path function binds a hold the emitter knows to be constant`, () => {
			const source = readFileSync(path, 'utf8');
			expect([...source.matchAll(CONSTANT_HOLD)].map((match) => match[0])).toEqual([]);
		});
	}
});
