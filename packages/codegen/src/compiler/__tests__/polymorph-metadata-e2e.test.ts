import { describe, it, expect } from 'vitest';
import { linkPredicted } from '../../__tests__/helpers/linked.ts';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { deriveVariantChildren } from '../model/variant-children.ts';
import { polymorphVisibleName } from '../../dsl/arm-names.ts';
import { evaluatePackage } from '../../dsl/evaluate-package.ts';
import { grammarPackage } from '../../grammars.ts';

describe('polymorph metadata — structural e2e', () => {
	it('python: assignment polymorph variants are derived structurally', async () => {
		const raw = await evaluatePackage(grammarPackage('python'));
		const linked = linkPredicted(raw);
		const structural = deriveVariantChildren(linked.rules);
		const assignmentVariants = structural.get('assignment');
		expect(assignmentVariants).toEqual([
			{ kind: polymorphVisibleName('assignment', 'untyped'), name: 'untyped', definedBy: 'override' },
			{ kind: polymorphVisibleName('assignment', 'uninitialized'), name: 'uninitialized', definedBy: 'override' },
			{ kind: polymorphVisibleName('assignment', 'typed'), name: 'typed', definedBy: 'override' }
		]);
	}, FULL_PIPELINE_TIMEOUT);

	it('rust: polymorph variants derived structurally for converted rules', async () => {
		const raw = await evaluatePackage(grammarPackage('rust'));
		const linked = linkPredicted(raw);
		const structural = deriveVariantChildren(linked.rules);

		const closureVariants = structural.get('closure_expression');
		expect(closureVariants).toEqual([
			{ kind: polymorphVisibleName('closure_expression', 'block'), name: 'block', definedBy: 'override' },
			{ kind: polymorphVisibleName('closure_expression', 'expr'), name: 'expr', definedBy: 'override' }
		]);
		const orPatternVariants = structural.get('or_pattern');
		expect(orPatternVariants).toEqual([
			{ kind: polymorphVisibleName('or_pattern', 'list'), name: 'list', definedBy: 'override' },
			{ kind: polymorphVisibleName('or_pattern', 'prefix'), name: 'prefix', definedBy: 'override' }
		]);
	}, FULL_PIPELINE_TIMEOUT);
});
