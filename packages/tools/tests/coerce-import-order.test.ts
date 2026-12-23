import { allGrammars } from '@sittir/codegen/grammars';
import { describe, expect, it, vi } from 'vitest';

describe('a grammar coercer module imported before anything else of its package', () => {
	it.each(allGrammars())('%s loads and exports its coercers', async (grammar) => {
		vi.resetModules();
		const coerce = (await import(`../../${grammar}/src/factories/coerce.ts`)) as Record<string, unknown>;
		expect(Object.keys(coerce).some((name) => name.startsWith('coerceTo') && typeof coerce[name] === 'function')).toBe(true);
	}, 60_000);
});
