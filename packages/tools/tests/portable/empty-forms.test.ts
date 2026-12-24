import type { PortableBuildTable } from '@sittir/types';
import { describe, expect, it } from 'vitest';

const tableOf = async (grammar: string): Promise<PortableBuildTable> => ((await import(`../../../${grammar}/src/portable/table.ts`)) as { readonly build: PortableBuildTable }).build;

describe.each(['python', 'rust', 'typescript', 'java', 'go'])('the build table of %s', (grammar) => {
	it('names as the empty form of a slot only a kind some path builds for an empty list', async () => {
		const { paths } = await tableOf(grammar);
		const arms = Object.values(paths).flatMap((row) => row.arms);
		const forms = new Set(arms.flatMap((arm) => (arm.builder !== undefined && arm.when.some((test) => 'empty' in test) ? [arm.builder] : [])));
		const named = new Set(arms.flatMap((arm) => arm.slots.flatMap((route) => route.steps.flatMap((step) => step.empty ?? []))));
		expect([...named].filter((builder) => !forms.has(builder))).toEqual([]);
	});
});

it("names python's empty suite", async () => {
	const { paths } = await tableOf('python');
	expect(paths['declaration.function']!.arms.some((arm) => arm.slots.some((route) => route.steps.some((step) => step.empty === 'suiteEmpty')))).toBe(true);
});
