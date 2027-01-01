import { describe, expect, it } from 'vitest';
import { readPortableTable } from '@semmetree/codegen/grammars';

describe.each(['python', 'rust', 'typescript', 'java', 'go'])('the build table of %s', (grammar) => {
	it('names as the empty form of a slot only a kind some path builds for an empty list', () => {
		const { paths } = readPortableTable(grammar)!;
		const arms = Object.values(paths).flatMap((row) => row.arms);
		const forms = new Set(arms.flatMap((arm) => (arm.builder !== undefined && arm.when.some((test) => 'empty' in test) ? [arm.builder] : [])));
		const named = new Set(arms.flatMap((arm) => arm.slots.flatMap((route) => route.steps.flatMap((step) => step.empty ?? []))));
		expect([...named].filter((builder) => !forms.has(builder))).toEqual([]);
	});
});

it("names python's empty suite", () => {
	const { paths } = readPortableTable('python')!;
	expect(paths['declaration.function']!.arms.some((arm) => arm.slots.some((route) => route.steps.some((step) => step.empty === 'suiteEmpty')))).toBe(true);
});
