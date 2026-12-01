import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import rust from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a nested config tagged with its kind id takes its options, %s storage', (nodeStorage) => {
	const engine = createEngine(rust, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('gives a tagged last match arm its trailing comma, three levels below the match expression', async () => {
		const rs = await engine;
		const built = rs.build.matchExpression({
			subject: rs.kinds.Expression,
			body: {
				matchBlockArms: {
					arms: [{ $type: rs.kinds.LastMatchArm, match: rs.kinds.MatchPattern, body: rs.kinds.Expression, $options: { trailingComma: rs.kinds.Comma } }]
				}
			}
		} as never) as unknown as { body(): readonly { trailingComma(): unknown }[] };
		expect(built.body()[0]!.trailingComma()).toBe(rs.kinds.Comma);
	});
});
