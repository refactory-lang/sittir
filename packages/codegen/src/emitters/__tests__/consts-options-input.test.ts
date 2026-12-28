import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileForGeneration } from '../../generate.ts';
import { grammarPackage } from '../../grammars.ts';
import { loadPackageIdTables } from '../../compiler/generated-metadata.ts';
import { formatSource } from '../../format-source.ts';
import { constsEmitInput } from '../consts.ts';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { emitThroughPin } from '../pinned/__tests__/support.ts';

describe('constsEmitInput', () => {
	it('carries every fact of the committed consts of a grammar', async () => {
		const pkg = grammarPackage('scm');
		const compilation = await compileForGeneration({ package: pkg, generatedIdTables: await loadPackageIdTables(pkg) });
		const input = constsEmitInput({ grammar: 'scm', nodeMap: compilation.nodeMap });
		const committed = readFileSync(join(pkg.dir, 'src', 'consts.ts'), 'utf8');
		if (isBootstrapped(bootstrapDir())) expect(await formatSource('src/consts.ts', emitThroughPin('src/consts.ts', input).text!)).toBe(committed);
	}, 120_000);
});
