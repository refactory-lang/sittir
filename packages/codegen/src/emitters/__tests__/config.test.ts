import { describe, expect, it } from 'vitest';
import { configEmitInput, configText } from '../config.ts';
import { isStableGrammar } from '../../grammars.ts';

describe('emitConfig', () => {
	it('lets an unstable grammar package run with no tests yet', () => {
		expect(configText(configEmitInput({ grammar: 'new-grammar', stable: false }))).toContain('passWithNoTests: true');
	});

	it('fails a stable grammar package whose tests go missing', () => {
		expect(configText(configEmitInput({ grammar: 'rust', stable: true }))).not.toContain('passWithNoTests');
	});

	it('runs every grammar package under the shared test base', () => {
		expect(configText(configEmitInput({ grammar: 'rust', stable: true }))).toContain('...sharedTest');
	});

	it('reads stability from the grammar package manifest', () => {
		expect(['rust', 'python', 'typescript', 'regex', 'scm'].every(isStableGrammar)).toBe(true);
		expect(isStableGrammar('no-such-grammar')).toBe(false);
	});
});
