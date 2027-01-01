import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

const rs = await createEngine(rust);
const block = () => rs.build.block();

describe('a bare crate visibility is the crate_visibility_modifier alias', () => {
	it('coerces its text, directly and through an item', () => {
		expect(rs.build.visibilityModifier('crate').$render()).toBe('crate');
		expect(rs.build.visibilityModifier('crate').$render()).toBe('crate');
		expect(rs.build.functionItem({ visibilityModifier: 'crate', name: 'f', parameters: [], body: block() }).$render()).toBe(
			'crate fn f() {}'
		);
	});

	it('coerces its own kind id, directly and through an item', () => {
		expect(rs.build.visibilityModifier(rust.kinds.CrateVisibilityModifier).$render()).toBe('crate');
		expect(rs.build.visibilityModifier(rust.kinds.CrateVisibilityModifier).$render()).toBe('crate');
		expect(
			rs.build.functionItem({ visibilityModifier: rust.kinds.CrateVisibilityModifier, name: 'f', parameters: [], body: block() }).$render()
		).toBe('crate fn f() {}');
	});

	it("refuses the crate keyword's id, which only pub(crate) holds, and takes it where pub is named", () => {
		// @ts-expect-error the caller writes pub(…) by naming its kind
		expect(() => rs.build.visibilityModifier(rust.kinds.Crate)).toThrow('VisibilityModifier.content');
		expect(rs.build.visibilityModifier.public.scope(rust.kinds.Crate).$render()).toBe('pub(crate)');
	});
});
