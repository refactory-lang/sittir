import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bindingsModulePath } from '@semmetree/codegen/bindings';
import { allGrammars } from '@semmetree/codegen/grammars';
import { bindingsModule } from '../../src/inventory/index.ts';

describe('the committed grammar.bindings.ts', () => {
	for (const grammar of allGrammars().filter((name) => existsSync(bindingsModulePath(name)))) {
		it(`is what the inventory writes for ${grammar}`, async () => {
			const { text } = await bindingsModule(grammar);
			expect(text).toBe(readFileSync(bindingsModulePath(grammar), 'utf8'));
		}, 120_000);
	}
});
