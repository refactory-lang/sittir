import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

describe.each(['arena', 'object'] as const)('a loose hoisted slot takes its wrapper as a config bag, %s storage', (nodeStorage) => {
	it('builds a property signature whose type is the type annotation as a bag, a bare kind id and a built annotation alike', async () => {
		using ts = await createEngine(typescript, { nodeStorage });
		const asBag = ts.build.propertySignature({ name: 'a', type: { type: ts.kinds.BooleanKeyword } });
		const asString = ts.build.propertySignature({ name: 'a', type: ts.kinds.BooleanKeyword });
		const asAnnotation = ts.build.propertySignature({ name: 'a', type: ts.build.typeAnnotation({ type: ts.kinds.BooleanKeyword }) });
		expect(String(ts.render(asBag))).toBe('a: boolean');
		expect(String(ts.render(asString))).toBe('a: boolean');
		expect(String(ts.render(asAnnotation))).toBe('a: boolean');
	});
});
