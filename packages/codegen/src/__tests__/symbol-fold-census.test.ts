import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deriveGeneratedIdTablesFromParserCSource, foldedSymbols } from '../compiler/generated-metadata.ts';
import { evaluatePackage } from '../dsl/evaluate-package.ts';
import { predictedIdTablesOf } from '../dsl/symbol-table.ts';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { grammarPackage, semmetreeDirOf } from '../grammars.ts';

const PINS: Record<string, number> = {
	rust: 13,
	typescript: 20,
	python: 10,
	scm: 4,
	regex: 1
};

describe('symbol fold census', () => {
	for (const [grammar, pin] of Object.entries(PINS)) {
		it(`${grammar}: the parser folds exactly ${pin} raw symbols onto another public symbol`, () => {
			const parserC = readFileSync(join(semmetreeDirOf(grammarPackage(grammar)), 'src', 'parser.c'), 'utf8');
			const folds = [...foldedSymbols(parserC)].map(([raw, publicSymbol]) => `${raw} -> ${publicSymbol}`);
			expect(folds.length, `${grammar} folds:\n${folds.join('\n')}`).toBe(pin);
		});

		it(`${grammar}: the predicted kind catalog folds the symbols the parser folds`, async () => {
			const parserC = readFileSync(join(semmetreeDirOf(grammarPackage(grammar)), 'src', 'parser.c'), 'utf8');
			const parsed = await deriveGeneratedIdTablesFromParserCSource(parserC, 'parser.c');
			expect(predictedIdTablesOf(await evaluatePackage(grammarPackage(grammar))).folds).toEqual(parsed.folds);
		}, FULL_PIPELINE_TIMEOUT);
	}
});
