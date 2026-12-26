import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transform } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackageDir } from '@sittir/codegen/grammars';

const IMPORTED = ['./raw.js', '../kinds.js', '../refused-words.js', '@sittir/common/utils'];
const PATTERN = /^const _(?:pattern|spelling)_\w+ = \/.+\/[a-z]*;$/;

describe('the loose builders read no table', () => {
	it.each(allGrammars())('%s: the module holds imports, functions and patterns alone', async (grammar) => {
		const source = readFileSync(join(grammarPackageDir(grammar), 'src/factories/coerce.ts'), 'utf8');
		const { code } = await transform(source, { loader: 'ts', target: 'esnext' });
		const statements = code.split('\n').filter((line) => /^[^\s})]/.test(line));

		expect(statements.filter((line) => !/^(?:import|export|function) /.test(line) && !PATTERN.test(line))).toEqual([]);
		expect([...code.matchAll(/^(?:import .*|\}) from "([^"]+)";$/gm)].map(([, from]) => from).filter((from) => !IMPORTED.includes(from!))).toEqual([]);
	});
});
