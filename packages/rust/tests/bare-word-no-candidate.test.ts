import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a bare word no candidate of its slot builds, %s storage', (nodeStorage) => {
	it('is refused at build, naming the kinds the slot admits', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		expect(() => rs.build.typeParameters('T' as never)).toThrow(
			'_resolveOne: "T" matches none of [metavariable, type_parameter, lifetime_parameter, const_parameter]'
		);
	});

	it('builds where each item is given as a kind the slot admits', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		const built = rs.build.typeParameters(rs.build.metavariable('T'), rs.build.typeParameter({ name: 'U' }));
		expect(built.$render().toString()).toBe('<$T, U>');
	});

	it('builds where an unaffixed candidate stands beside an affixed one', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		const built = rs.build.functionItem({ name: 'f', parameters: rs.build.parameters(), body: rs.build.block({ statements: [] }) });
		expect(built.$render().toString()).toBe('fn f() {}');
	});
});
