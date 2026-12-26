import { describe, it, expect } from 'vitest';
import { Command } from 'commander';
import { toolModules, registerTools } from '../../../src/commands/tool/index.ts';

const EXPECTED = [
	'assemble-shape-census',
	'ast-diff',
	'backer-parity',
	'bindings-inventory',
	'bootstrap-grammar',
	'build-instructions',
	'cargo-test-tally',
	'check-baseline',
	'check-perf',
	'classify',
	'codemod-corpus',
	'compare-parsers',
	'compare-public-names',
	'corpus-coverage-census',
	'default-diff',
	'defect-histogram',
	'diff-failures',
	'dump-ast-mismatches',
	'emit-factory-source',
	'encode-stack',
	'exercise',
	'fetch-corpus',
	'field-provenance',
	'gap-census',
	'glossary-keys',
	'grammar-diagnostics',
	'grammar-rule',
	'hoist-census',
	'hoisted-census',
	'inspect-refs',
	'inspect-type',
	'list-kinds',
	'native-images',
	'output-gate',
	'override-census',
	'paired-decide',
	'paired-reference',
	'paired-refs',
	'phantom-kinds',
	'portable-admission',
	'portable-input-census',
	'probe-kind',
	'probe-parity',
	'probe-stages',
	'probe-validate',
	'profile',
	'profile-factory',
	'propose-14',
	'rebuild-gaps',
	'separated-lists',
	'sync-base',
	'test-durations',
	'test-failures',
	'test-history',
	'type-errors',
	'text-kind-overlap',
	'spelled-trivia',
	'storage-parity',
	'trivia-placement',
	'trivia-timing',
	'uncovered-content',
	'variant-derivation-probe',
	'vocabulary-features',
	'walk'
];

describe('tool namespace', () => {
	it('registers exactly the listed tools', () => {
		expect(toolModules.map((m) => m.name).sort()).toEqual([...EXPECTED].sort());
	});

	it('registerTools creates a `tool` group with every tool under it', () => {
		const program = new Command();
		registerTools(program);
		const tool = program.commands.find((c) => c.name() === 'tool');
		expect(tool).toBeDefined();
		expect(tool!.commands.map((c) => c.name()).sort()).toEqual([...EXPECTED].sort());
	});
});
