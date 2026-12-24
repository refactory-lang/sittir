import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a bare word no candidate of its slot builds, %s storage', (nodeStorage) => {
	it('is refused at build, naming the kinds the slot admits', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		expect(() => rs.build.whereClause('T' as never)).toThrow(
			'_resolveOne: "T" matches none of [where_predicate_lifetime, where_predicate_type_bound]'
		);
	});

	it('builds where each item is given as a kind the slot admits', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		const built = rs.build.typeParameters(rs.build.typeParameter({ name: 'T' }), rs.build.typeParameter({ name: 'U' }));
		expect(built.$render().toString()).toBe('<T, U>');
	});

	it('builds where an unaffixed candidate stands beside an affixed one', async () => {
		using rs = await createEngine(rust, { nodeStorage });
		const built = rs.build.functionItem({ name: 'f', parameters: rs.build.parameters(), body: rs.build.block({ statements: [] }) });
		expect(built.$render().toString()).toBe('fn f() {}');
	});
});
