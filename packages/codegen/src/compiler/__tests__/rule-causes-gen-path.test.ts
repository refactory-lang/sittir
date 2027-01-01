import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../compile.ts';
import { blockedRecords } from '@semmetree/model/grammar-diagnostics';
import { grammarPackage } from '../../grammars.ts';

const RULE_CAUSE_CODES = /^(rule-|render-only|vocabulary-)/;

describe('rule-cause diagnostics on the gen path (with generated id tables)', () => {
	for (const grammar of ['python', 'rust']) {
		it(`${grammar}: renderAs keys are judged by their authored names, so none is reported as not external`, async () => {
			const compilation = await compileGrammar({ package: grammarPackage(grammar) });
			const ruleCauses = compilation.grammarDiagnostics.filter((d) => RULE_CAUSE_CODES.test(d.code));
			expect(ruleCauses.filter((d) => d.code === 'render-only-not-external')).toEqual([]);
			expect(blockedRecords(ruleCauses, compilation.raw.expectDiagnostics)).toEqual([]);
		}, 120_000);
	}

	it("typescript: every rejected-syntax witness holds by upstream's parser, with no expectDiagnostics entry for one", async () => {
		const compilation = await compileGrammar({ package: grammarPackage('typescript') });
		expect(compilation.grammarDiagnostics.filter((d) => d.code.startsWith('rule-cause-')).map((d) => `${d.code}:${d.ownerKind}`)).toEqual([]);
	}, 120_000);
});
