import { describe, it, expect } from 'vitest';
import { resolveGrammars, resolveBackends } from '../../src/framework/resolvers.ts';
import { stableGrammars } from '@semmetree/codegen/grammars';

describe('resolvers', () => {
	it('resolveGrammars refuses an unknown name and defaults to the stable grammars', () => {
		expect(resolveGrammars(['rust', 'go'])).toEqual(['rust', 'go']);
		expect(() => resolveGrammars(['rust', 'bogus'])).toThrow("unknown grammar 'bogus'");
		expect(resolveGrammars([])).toEqual(stableGrammars());
	});
	it('resolveBackends returns native only', () => {
		expect(resolveBackends('native')).toEqual(['native']);
	});
});
