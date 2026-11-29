import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';
import { coerceToLastMatchArm, coerceToMatchArmWithComma, coerceToMatchBlock } from '../src/factories/coerce.ts';

await createEngine(rust);

describe('a loose entry whose one slot holds a child built from spread elements', () => {
	const arms = () => [coerceToMatchArmWithComma({ match: { pattern: 'a' }, body: 'a' }), coerceToLastMatchArm({ match: { pattern: 'b' }, body: 'b' })] as const;

	it('takes the spread elements the strict builder takes', () => {
		expect(coerceToMatchBlock(...arms()).matchBlockArms()?._arms).toHaveLength(2);
	});

	it('passes its own node through when given one argument', () => {
		const own = coerceToMatchBlock(...arms());
		expect(coerceToMatchBlock(own)).toBe(own);
	});
});
