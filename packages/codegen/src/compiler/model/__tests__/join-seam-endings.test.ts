import { afterEach, describe, expect, it, vi } from 'vitest';
import { JOIN_DERIVATION_TIMEOUT } from '../../../__tests__/helpers/timeouts.ts';
import { grammarPackage, sittirDirOf } from '../../../grammars.ts';
import { compileGrammar } from '../../compile.ts';
import { readJoinSeams } from '../join-seams/file.ts';
import { deriveJoinSeams, joinSeamInputOf } from '../join-seams/index.ts';
import { ParseOracle } from '../join-seams/oracle.ts';

afterEach(() => void vi.restoreAllMocks());

describe('the proof of a token that joins with some of its texts', () => {
	it(
		'parses a text for each character the token can end in, not one for all of them',
		async () => {
			const pkg = grammarPackage('scm');
			const { nodeMap, evaluated, generatedIdTables } = await compileGrammar({ package: pkg });
			const parsed: string[] = [];
			const parse = ParseOracle.prototype.parse;
			vi.spyOn(ParseOracle.prototype, 'parse').mockImplementation(function (this: ParseOracle, text) {
				parsed.push(text);
				return parse.call(this, text);
			});
			deriveJoinSeams(joinSeamInputOf(nodeMap, evaluated, generatedIdTables, 'scm'));
			const pairs = readJoinSeams(sittirDirOf(pkg))!
				.pairs.map(({ pair }) => pair)
				.filter((pair) => pair.endsWith('.'));
			expect(pairs).toEqual(expect.arrayContaining(['0.', '9.', 'a.', 'z.']));
			expect(pairs.filter(([end, next]) => !parsed.some((text) => text.includes(`${end} ${next}`)))).toEqual([]);
		},
		JOIN_DERIVATION_TIMEOUT
	);
});
