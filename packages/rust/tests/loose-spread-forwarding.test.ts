import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { scopeBuilders } from '@semmetree/common/engine';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';
import * as coercers from '../src/factories/coerce.ts';

const engine = await sharedEngine(() => createEngine(rust));
const { coerceToLastMatchArm, coerceToMatchArmExpression, coerceToMatchBlock } = scopeBuilders(engine, { ...coercers });

describe('a loose entry whose one slot holds a child built from spread elements', () => {
	const arms = () => [coerceToMatchArmExpression({ match: { pattern: 'a' }, body: 'a' }), coerceToLastMatchArm({ match: { pattern: 'b' }, body: 'b' })] as const;

	it('takes the spread elements the strict builder takes', () => {
		expect(coerceToMatchBlock(...arms()).matchBlockArms()).toHaveLength(2);
	});

	it('passes its own node through when given one argument', () => {
		const own = coerceToMatchBlock(...arms());
		expect(coerceToMatchBlock(own)).toBe(own);
	});
});
