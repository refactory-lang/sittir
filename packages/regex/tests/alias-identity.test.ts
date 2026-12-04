import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import regex from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a regex alias over a visible kind keeps its own identity, %s storage', (nodeStorage) => {
	it('builds a property name from text as a property name', async () => {
		using rx = await createEngine(regex, { nodeStorage });
		const built = rx.build.unicodePropertyValueExpression({ unicodePropertyValueExpressionGroup: { unicodePropertyName: 'Script' }, unicodePropertyValue: 'Greek' });
		expect(built.unicodePropertyValueExpressionGroup()!.unicodePropertyName().$type).toBe(rx.kinds.UnicodePropertyName);
	});
});
