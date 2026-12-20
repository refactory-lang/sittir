import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileForGeneration } from '../../generate.ts';
import { grammarPackage } from '../../grammars.ts';
import { loadPackageIdTables } from '../../compiler/generated-metadata.ts';
import { formatSource } from '../../run-codegen.ts';
import { isEmitInput } from '../is.ts';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { emitThroughPin } from '../pinned/__tests__/support.ts';

const built = async (grammar: string) => {
	const pkg = grammarPackage(grammar);
	const generatedIdTables = await loadPackageIdTables(pkg);
	const compilation = await compileForGeneration({ package: pkg, generatedIdTables });
	return { pkg, input: isEmitInput({ grammar, nodeMap: compilation.nodeMap, generatedIdTables }) };
};

describe('isEmitInput', () => {
	it.each(['scm'])('carries every fact of the committed guards of %s', async (grammar) => {
		const { pkg, input } = await built(grammar);
		const committed = readFileSync(join(pkg.dir, 'src', 'is.ts'), 'utf8');
		if (isBootstrapped(bootstrapDir())) expect(await formatSource('src/is.ts', emitThroughPin('src/is.ts', input).text!)).toBe(committed);
	}, 300_000);
});
