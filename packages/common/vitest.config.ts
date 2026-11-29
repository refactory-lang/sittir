import { defineConfig } from 'vitest/config';
import { sharedTest } from '../../vitest.base.config.ts';

export default defineConfig({
	test: {
		...sharedTest,
		include: ['tests/**/*.test.ts'],
		exclude: ['**/node_modules/**', '**/dist/**']
	}
});
