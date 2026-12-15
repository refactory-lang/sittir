import type { ConfigEmitInput } from './inputs/small-modules.ts';

export interface EmitConfigConfig {
	grammar: string;
	stable: boolean;
}

export function configEmitInput(config: EmitConfigConfig): ConfigEmitInput {
	return { stable: config.stable };
}

export function configText(input: ConfigEmitInput): string {
	return [
		`import { defineConfig } from 'vitest/config';`,
		`import { sourceAliases } from '../codegen/src/grammars.ts';`,
		`import { sharedTest } from '../../vitest.base.config.ts';`,
		'',
		'export default defineConfig({',
		'  resolve: { alias: sourceAliases() },',
		'  test: {',
		'    ...sharedTest,',
		"    include: ['tests/**/*.test.ts'],",
		...(input.stable ? [] : ['    passWithNoTests: true,']),
		"    env: { SITTIR_BACKEND: 'native' },",
		'  },',
		'});',
		''
	].join('\n');
}
