import { describe, expect, it } from 'vitest';
import { diagnoseGrammar } from '../compile.ts';
import { loadPackageIdTables } from '../generated-metadata.ts';
import { evaluatePackage } from '../../dsl/evaluate-package.ts';
import { grammarPackage } from '../../grammars.ts';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';

describe('a delimiter facet that is neither an input nor derivable', () => {
	it('blocks the diagnosis under the grammar, and does not escape it', async () => {
		const pkg = grammarPackage('python');
		const evaluated = await evaluatePackage(pkg);
		const options = { ...(evaluated.options as Record<string, unknown>) };
		expect(options).toHaveProperty('string_start');
		delete options.string_start;
		const diagnosis = diagnoseGrammar({ grammar: 'python', evaluated: { ...evaluated, options: options as typeof evaluated.options }, generatedIdTables: await loadPackageIdTables(pkg) });
		expect(diagnosis.passed).toBe(false);
		expect(diagnosis.blocked).toContainEqual(expect.objectContaining({ grammar: 'python', message: expect.stringContaining("facet 'quote' is neither an input nor derivable") }));
	}, FULL_PIPELINE_TIMEOUT);
});
