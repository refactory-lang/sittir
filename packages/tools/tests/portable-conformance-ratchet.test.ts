import { describe, expect, it } from 'vitest';
import { formatConformance, portableConformance } from '../src/portable/conformance.ts';

const CEILING = { rust: 2, python: 3, typescript: 4, go: 111, java: 93 } as const;

const TYPE_TEST_CEILING: Readonly<Partial<Record<keyof typeof CEILING, Readonly<Record<string, number>>>>> = {
	go: { 'packages/go/tests/map-fits.portable.test-d.ts': 1 },
	java: { 'packages/java/tests/map-fits.portable.test-d.ts': 1 }
};

describe('portable conformance ratchet', () => {
	for (const [grammar, ceiling] of Object.entries(CEILING) as [keyof typeof CEILING, number][]) {
		it(`${grammar}: ${ceiling} conformance errors under tsrs, none unclassified, none outside the module and its type tests at their ceilings`, async () => {
			const report = await portableConformance(grammar);
			if (report === undefined) throw new Error(`${grammar} emitted no typed module`);
			const shown = formatConformance(report);
			const count = (name: string): number | undefined => report.causes.find((cause) => cause.name === name)?.count;
			expect(count('unclassified'), shown).toBe(0);
			expect(count('outside'), shown).toBe(0);
			expect(Object.fromEntries(report.typeTests.filter((test) => test.errors > 0).map((test) => [test.file, test.errors])), shown).toEqual(TYPE_TEST_CEILING[grammar] ?? {});
			expect(report.total, report.total < ceiling ? `${grammar} fell to ${report.total}: lower its ceiling\n${shown}` : `${grammar} rose above its ceiling\n${shown}`).toBe(ceiling);
		}, 150_000);
	}
});
