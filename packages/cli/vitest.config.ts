import { defineConfig } from 'vitest/config';
import { sharedTest } from '../../vitest.base.config.ts';
import { sourceAliases } from '../codegen/src/grammars.ts';

export default defineConfig({
	resolve: {
		alias: [...sourceAliases()]
	},
	test: {
		...sharedTest,
		include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
		exclude: ['**/node_modules/**', '**/dist/**']
	}
});
